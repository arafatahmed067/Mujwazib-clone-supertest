/* Time and number formatting for the video player and playlist lists. Pure functions, tested in tests/media-format.test.mjs. */

/* 75 -> "1:15", 3725 -> "1:02:05". Anything that is not a positive finite number gives "0:00". */
export function formatTime(sec) {
  const s = Number.isFinite(sec) && sec > 0 ? Math.floor(sec) : 0;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const p = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${p(m)}:${p(r)}` : `${m}:${p(r)}`;
}

const BN = '০১২৩৪৫৬৭৮৯';
/* Replaces ASCII digits with Bangla digits when the interface language is Bangla. */
export const localDigits = (lang, text) => (lang === 'bn' ? String(text).replace(/\d/g, (d) => BN[d]) : String(text));

/* Total length of a set of videos as hours and minutes. Videos without a known length are skipped. Returns null when nothing is known. */
export function totalMinutes(items) {
  const known = items.map((i) => i?.duration).filter((d) => Number.isFinite(d) && d > 0);
  if (!known.length) return null;
  return Math.max(1, Math.round(known.reduce((a, b) => a + b, 0) / 60));
}
export const hoursMinutes = (min) => ({ h: Math.floor(min / 60), m: min % 60 });
