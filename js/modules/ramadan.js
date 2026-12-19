/* ==========================================================================
   MUWAZIB 0.20.0 — Ramadan Timetable Module (#ramadan)
   Ramadan 2026 has concluded, so 2026 schedules are removed.
   Ramadan 2027 (1448 AH) is selectable and clearly states it will be added
   when verified schedules are officially published — zero fake dates/times.
   ========================================================================== */
import { getLocationPrefs } from '../services/location.js';
import { num } from './salah.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const st = {
  year: 2027,
};

let ctxRef = null;

function paint() {
  const root = document.getElementById('rm-root');
  if (root && ctxRef) root.innerHTML = innerView(ctxRef);
}

function innerView(ctx) {
  const { lang } = ctx;
  const isBn = lang === 'bn';
  const loc = getLocationPrefs();
  const locName = isBn ? (loc.nameBn || loc.name) : loc.name;

  const topBar = `<div class="rm-bar">
    <div>
      <h1>${isBn ? 'রমজান ২০২৭' : 'Ramadan 2027'}</h1>
      <p class="muted">${esc(locName)} · ${isBn ? '১৪৪৮ হিজরি' : '1448 AH'}</p>
    </div>
    <div class="rm-years" role="group" aria-label="${isBn ? 'বছর নির্বাচন করুন' : 'Select year'}">
      <button type="button" class="rd-btn rd-btn-sm rd-btn-primary" data-rm="year" data-y="2027" aria-pressed="true">${num(lang, 2027)}</button>
    </div>
  </div>`;

  const card = `<section class="rm-hero rm-upcoming">
    <div class="rm-upcoming-icon" aria-hidden="true">🌙</div>
    <span class="rd-kicker">${isBn ? 'রমজান ১৪৪৮ হিজরি · ২০২৭' : 'Ramadan 1448 AH · 2027'}</span>
    <h2>${isBn ? 'ইন শা আল্লাহ রমজান ২০২৭-এ যুক্ত করা হবে' : 'Will be added in Ramadan 2027, In sha Allah'}</h2>
    <p class="rm-upcoming-lead">${isBn
      ? 'রমজান ২০২৬ সম্পন্ন হয়েছে। যাচাইকৃত ও সঠিক সাহরি ও ইফতারের সময়সূচি প্রকাশিত হলে ইন শা আল্লাহ রমজান ২০২৭-এর সময়সূচি এখানে যুক্ত করা হবে।'
      : 'Ramadan 2026 has passed. Verified Suhoor, Iftar, and daily fasting timetables will be added here for Ramadan 2027, In sha Allah.'}</p>
    <div class="rm-honest-note">
      <strong>${isBn ? 'স্বচ্ছতার নোট' : 'Accuracy Commitment'}</strong>
      <p class="muted">${isBn
        ? 'মুওয়াযিব কখনোই অনুমানভিত্তিক বা পুরোনো বছরের (২০২৬) সময়সূচিকে ২০২৭ হিসেবে দেখায় না। চাঁদ দেখা ও স্থানীয় গণনা পদ্ধতি অনুসারে সঠিক সময়সূচি প্রকাশের পরই তা যোগ করা হবে।'
        : 'MUWAZIB does not display estimated dates or reuse 2026 timings for 2027. Official prayer schedules depend on local moon sighting and calculation standards, and will appear once verified.'}</p>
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
      st.year = Number(b.dataset.y) || 2027;
      paint();
    }
  });
}
