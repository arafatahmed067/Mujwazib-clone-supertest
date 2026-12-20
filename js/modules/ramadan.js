/* ==========================================================================
   MUWAZIB 0.20.2 — Ramadan Timetable Module (#ramadan)
   - Dynamic year selection (never hardcoded to a single year).
   - Defensively loads calculated timetable via UmmahAPI getRamadanTimetable()
     and clearly labels it as calculated (actual start depends on local moon
     sighting) along with the user's Hijri adjustment setting.
   - If offline / uncached / unexpected response shape, falls back cleanly
     to the honest "will be added" card (zero invented dates or times).
   ========================================================================== */
import { getLocationPrefs } from '../services/location.js';
import { getRamadanTimetable } from '../services/ummah-api.js';
import { getHijriAdjustment, hijriFor } from '../services/hijri.js';
import { localIso } from '../services/tracker.js';
import { num } from './salah.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * Scans all days in a Gregorian year using local dates and hijriFor() to find
 * every Ramadan (Hijri month === 9) occurring in that Gregorian year.
 * Returns an array of { hijriYear, startDate, endDate } (empty if Hijri is unavailable).
 */
export function findRamadansInYear(gregorianYear) {
  const y = Number(gregorianYear);
  if (!Number.isInteger(y) || y < 1900 || y > 2200) return [];
  const groups = new Map();
  const dt = new Date(y, 0, 1, 12, 0, 0);
  while (dt.getFullYear() === y) {
    const ds = localIso(dt);
    const h = hijriFor(ds, 0);
    if (h && !h.unavailable && h.month === 9 && Number.isInteger(h.year)) {
      if (!groups.has(h.year)) groups.set(h.year, { hijriYear: h.year, startDate: ds, endDate: ds });
      else groups.get(h.year).endDate = ds;
    }
    dt.setDate(dt.getDate() + 1);
  }
  return [...groups.values()].sort((a, b) => a.hijriYear - b.hijriYear);
}

/**
 * Picks the best Ramadan occurrence for a Gregorian year:
 * - If today is inside one, returns that one.
 * - Else if a Gregorian year has two Ramadans, picks the next upcoming one.
 * - Else returns the first (or null if none found / calendar unavailable).
 */
export function findRamadanForYear(gregorianYear, todayIso = localIso()) {
  const list = findRamadansInYear(gregorianYear);
  if (!list.length) return null;
  const active = list.find((r) => todayIso >= r.startDate && todayIso <= r.endDate);
  if (active) return active;
  const upcoming = list.find((r) => r.startDate >= todayIso);
  return upcoming || list[0];
}

export function isTodayInRamadan(todayIso = localIso()) {
  const h = hijriFor(todayIso);
  return !!(h && !h.unavailable && h.month === 9);
}

function computeDefaultYear() {
  const now = new Date();
  const today = localIso(now);
  const y = now.getFullYear();
  const r = findRamadanForYear(y, today);
  if (r && r.endDate < today) return y + 1;
  return y;
}

const st = {
  year: computeDefaultYear(),
  status: 'idle', // 'idle' | 'loading' | 'ok' | 'unavailable'
  rows: [],
  meta: null,
  reqId: 0,
  loadedKey: '',
};

let ctxRef = null;

function paint() {
  const root = document.getElementById('rm-root');
  if (root && ctxRef) root.innerHTML = innerView(ctxRef);
}

/* Defensive parser: never invents fields or times. Accepts only rows with a readable date and fajr/suhoor + maghrib/iftar. */
export function parseRamadanResponse(data) {
  if (!data || typeof data !== 'object') return [];
  const rawList = Array.isArray(data.days)
    ? data.days
    : Array.isArray(data.schedule)
      ? data.schedule
      : Array.isArray(data.timetable)
        ? data.timetable
        : Array.isArray(data)
          ? data
          : [];
  const rows = [];
  for (let i = 0; i < rawList.length; i++) {
    const r = rawList[i];
    if (!r || typeof r !== 'object') continue;
    const pt = r.prayer_times || r.timings || r;
    const suhoor = pt.fajr || pt.Fajr || pt.suhoor || r.suhoor || pt.imsak || '';
    const iftar = pt.maghrib || pt.Maghrib || pt.iftar || r.iftar || '';
    const date = r.date || r.gregorian_date || r.gregorian?.date || '';
    const day = Number(r.ramadan_day || r.day || i + 1);
    if (!date || !suhoor || !iftar) continue;
    rows.push({
      day: Number.isInteger(day) && day > 0 ? day : i + 1,
      date: String(date),
      suhoor: String(suhoor).split(' ')[0],
      iftar: String(iftar).split(' ')[0],
    });
  }
  return rows;
}

async function loadRamadan(force = false) {
  const loc = getLocationPrefs();
  const key = `${loc.lat.toFixed(2)},${loc.lng.toFixed(2)}:${loc.method}:${loc.madhab}:${st.year}`;
  if (!force && st.loadedKey === key && st.status !== 'idle') return;
  st.loadedKey = key;
  const reqId = ++st.reqId;
  st.status = 'loading';
  st.rows = [];
  paint();
  const res = await getRamadanTimetable(
    { lat: loc.lat, lng: loc.lng, year: st.year, method: loc.method, madhab: loc.madhab },
    { force }
  );
  if (reqId !== st.reqId) return;
  if (res.ok && res.data) {
    const parsed = parseRamadanResponse(res.data);
    if (parsed.length >= 28) {
      st.rows = parsed;
      st.meta = { cached: !!res.cached, offline: !!res.offline, method: loc.method, madhab: loc.madhab };
      st.status = 'ok';
      paint();
      return;
    }
  }
  st.status = 'unavailable';
  st.rows = [];
  paint();
}

function innerView(ctx) {
  const { lang, t } = ctx;
  const isBn = lang === 'bn';
  const loc = getLocationPrefs();
  const locName = isBn ? (loc.nameBn || loc.name) : loc.name;
  const adj = getHijriAdjustment();
  const curYear = computeDefaultYear();
  const years = [curYear, curYear + 1];
  const ramInfo = findRamadanForYear(st.year, localIso());
  const hijriLabel = ramInfo
    ? `${num(lang, ramInfo.hijriYear)} ${isBn ? 'হিজরি' : 'AH'}`
    : '';

  const topBar = `<div class="rm-bar">
    <div>
      <h1>${isBn ? 'রমজান' : 'Ramadan'} ${num(lang, st.year)}</h1>
      <p class="muted">${esc(locName)}${hijriLabel ? ` · ${esc(hijriLabel)}` : ''}</p>
    </div>
    <div class="rm-years" role="group" aria-label="${isBn ? 'বছর নির্বাচন করুন' : 'Select year'}">
      ${years.map((y) => `<button type="button" class="rd-btn rd-btn-sm${st.year === y ? ' rd-btn-primary' : ' rd-btn-ghost'}" data-rm="year" data-y="${y}" aria-pressed="${st.year === y}">${num(lang, y)}</button>`).join('')}
    </div>
  </div>`;

  if (st.status === 'loading') {
    return `${topBar}<p class="rd-status" role="status">${esc(t('rm_loading'))}</p>`;
  }

  if (st.status === 'ok' && st.rows.length) {
    const calcNote = t('rm_calculatedLabel')
      .replace('{city}', locName)
      .replace('{method}', loc.method)
      .replace('{madhab}', loc.madhab);
    const adjNote = t('rm_hijriAdjNote').replace('{adj}', num(lang, adj));
    return `${topBar}
      <div class="rm-honest-note">
        <p>${esc(calcNote)}</p>
        <p class="muted">${esc(adjNote)}</p>
      </div>
      <div class="pt-table-wrap">
        <table class="pt-table">
          <thead>
            <tr>
              <th>${esc(t('rm_day'))}</th>
              <th>${esc(t('rm_date'))}</th>
              <th>${esc(t('rm_suhoor'))}</th>
              <th>${esc(t('rm_iftar'))}</th>
            </tr>
          </thead>
          <tbody>
            ${st.rows.map((r) => `<tr>
              <td><b>${num(lang, r.day)}</b></td>
              <td>${esc(r.date)}</td>
              <td>${esc(r.suhoor)}</td>
              <td>${esc(r.iftar)}</td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>`;
  }

  const card = `<section class="rm-hero rm-upcoming">
    <div class="rm-upcoming-icon" aria-hidden="true">🌙</div>
    <span class="rd-kicker">${isBn ? 'রমজান' : 'Ramadan'} ${num(lang, st.year)}${hijriLabel ? ` · ${esc(hijriLabel)}` : ''}</span>
    <h2>${isBn ? `ইন শা আল্লাহ রমজান ${num(lang, st.year)}-এ যুক্ত করা হবে` : `Will be added in Ramadan ${st.year}, In sha Allah`}</h2>
    <p class="rm-upcoming-lead">${isBn
      ? `যাচাইকৃত ও সঠিক সাহরি ও ইফতারের সময়সূচি প্রকাশিত হলে ইন শা আল্লাহ রমজান ${num(lang, st.year)}-এর সময়সূচি এখানে যুক্ত করা হবে।`
      : `Verified Suhoor, Iftar, and daily fasting timetables will be added here for Ramadan ${st.year}, In sha Allah.`}</p>
    <div class="rm-honest-note">
      <strong>${isBn ? 'স্বচ্ছতার নোট' : 'Accuracy Commitment'}</strong>
      <p class="muted">${isBn
        ? 'মুওয়াযিব কখনোই অনুমানভিত্তিক বা পুরোনো বছরের সময়সূচিকে নতুন বছর হিসেবে দেখায় না। চাঁদ দেখা ও স্থানীয় গণনা পদ্ধতি অনুসারে সঠিক সময়সূচি প্রকাশের পরই তা যোগ করা হবে।'
        : 'MUWAZIB does not display invented dates or reuse prior years’ timings. Official schedules depend on local moon sighting and calculation standards.'}</p>
      <p class="muted">${esc(t('rm_fallbackNote'))} ${esc(t('rm_hijriAdjNote').replace('{adj}', num(lang, adj)))}</p>
    </div>
    <div class="rm-upcoming-acts">
      <a class="rd-btn rd-btn-primary" href="#worship">${isBn ? 'আজকের নামাজের সময় দেখুন' : 'View Today’s Prayer Times'}</a>
      <a class="rd-btn rd-btn-ghost" href="#quran">${isBn ? 'কুরআন পড়ুন' : 'Read Al-Qur’an'}</a>
    </div>
  </section>`;

  return `${topBar}${card}`;
}

export function ramadanView(ctx) {
  ctxRef = ctx;
  queueMicrotask(() => loadRamadan(false));
  return `<div id="rm-root">${innerView(ctx)}</div>`;
}

let bound = false;
export function ramadanInit() {
  if (bound) return;
  bound = true;
  document.addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-rm]');
    if (!b) return;
    if (b.dataset.rm === 'year') {
      st.year = Number(b.dataset.y) || computeDefaultYear();
      st.status = 'idle';
      paint();
      loadRamadan(false);
    }
  });
}
