/* ==========================================================================
   Quranic Waqf / Wasl annotation helpers (moved from bn-translit.js in 0.29.0).
   Never edits, retypes, or normalizes Quran text.
   When highlighting is enabled, wraps the ENTIRE word together with its waqf
   sign(s) in a single text node inside <mark> so Arabic shaping is never split.
   When tags are stripped and HTML entities decoded, output equals input verbatim.
   ========================================================================== */

export const WAQF_GUIDE = [
  { ch: '\u06D9', short: { en: 'Don’t stop', bn: 'থামবেন না' }, sym: 'لا', cls: 'wq-la', en: 'Do NOT stop (La Taqf) — connected to next phrase/Ayah', bn: 'থামবেন না (লা) — পরের অংশের সাথে সংযুক্ত' },
  { ch: '\u06D6', short: { en: 'Better to continue', bn: 'মিলিয়ে পড়া উত্তম' }, sym: 'صلى', cls: 'wq-wasl', en: 'Continue is better (Al-Wasl Awla)', bn: 'একটানা পড়ে যাওয়া উত্তম (সল্লা)' },
  { ch: '\u06D7', short: { en: 'Better to stop', bn: 'থামা উত্তম' }, sym: 'قلى', cls: 'wq-waqf', en: 'Stopping is better (Al-Waqf Awla)', bn: 'থামা উত্তম (কল্লা)' },
  { ch: '\u06D8', short: { en: 'Must stop', bn: 'অবশ্যই থামুন' }, sym: 'مـ', cls: 'wq-lazim', en: 'Mandatory stop (Waqf Lazim)', bn: 'অবশ্যই থামুন (ওয়াকফে লাযিম)' },
  { ch: '\u06DA', short: { en: 'Stop or continue', bn: 'থামা বা চলা যায়' }, sym: 'ج', cls: 'wq-jaiz', en: 'Permissible stop (Waqf Ja’iz)', bn: 'থামা বা চলা উভয়ই জায়েয (জীম)' },
  { ch: '\u06DB', short: { en: 'Stop at one of the two ∴', bn: 'দুই ∴ এর একটিতে থামুন' }, sym: 'ۛ', cls: 'wq-muanaqa', en: 'Embracing stop — pause at one of the two, not both', bn: 'মুআনাকা — দুটির যেকোনো একটিতে থামুন' },
  { ch: '\u06DC', short: { en: 'Short pause, no breath', bn: 'শ্বাস না ছেড়ে একটু থামুন' }, sym: 'س', cls: 'wq-sakta', en: 'Saktah — pause briefly without taking a breath', bn: 'সাকতাহ — শ্বাস না ছেড়ে অল্প থামুন' },
  { ch: '\u06E9', short: { en: 'Sajdah', bn: 'সিজদা' }, sym: '۩', cls: 'wq-sajdah', en: 'Sajdah verse (Prostration of recitation)', bn: 'সিজদার আয়াত (তেলাওয়াতে সিজদা)' },
];

const WAQF_MAP = new Map(WAQF_GUIDE.map((w) => [w.ch, w]));
const WAQF_CHARS = new Set(WAQF_MAP.keys());
const WAQF_ONLY_RX = /^[\u06D6\u06D7\u06D8\u06D9\u06DA\u06DB\u06DC\u06E9]+$/;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/* U+06DC marks a saktah only at the END of a word. Inside a word (2:245, 7:69, 52:37)
   it is a small seen that guides pronunciation, so it is not a pause. */
const SAKTA_RX = /\u06DC(?=[\u06D6-\u06DB]*$)/;
const PRIORITY = ['\u06D8', '\u06D9', '\u06DC', '\u06DB', '\u06D7', '\u06DA', '\u06D6', '\u06E9'];

function findSigns(word) {
  return PRIORITY.filter((ch) => (ch === '\u06DC' ? SAKTA_RX.test(word) : word.includes(ch))).map((ch) => WAQF_MAP.get(ch));
}

const findWaqfInfo = (str) => findSigns(str)[0] || null;

/* Every sign in an ayah, in reading order, with the word it follows. */
export function listWaqfStops(text) {
  const stops = [];
  let prev = '';
  for (const tok of String(text ?? '').split(/\s+/).filter(Boolean)) {
    const alone = WAQF_ONLY_RX.test(tok);
    const word = alone && prev ? `${prev} ${tok}` : tok;
    for (const info of findSigns(tok)) stops.push({ info, word });
    if (!alone) prev = tok;
  }
  return stops;
}

function wrapWaqf(raw, info, isBn) {
  const tip = isBn ? info.bn : info.en;
  return `<mark class="wq-mark ${info.cls}" title="${esc(tip)}" aria-label="${esc(tip)}">${esc(raw)}</mark>`;
}

export function formatArabicWithWaqf(text, highlight = true, isBn = false) {
  const raw = String(text ?? '');
  if (!highlight) return esc(raw);

  // Split into alternating non-whitespace tokens and whitespace runs.
  // Every original character (including exact whitespace) is preserved verbatim.
  const tokens = raw.split(/(\s+)/);
  const out = [];

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (!tok) continue;

    // Whitespace token: emit verbatim (unless consumed when merging a standalone waqf mark below)
    if (/^\s+$/.test(tok)) {
      out.push({ raw: tok, html: esc(tok), isWs: true, isWord: false });
      continue;
    }

    const info = findWaqfInfo(tok);
    if (!info) {
      out.push({ raw: tok, html: esc(tok), isWs: false, isWord: true });
      continue;
    }

    // If this token contains ONLY waqf sign(s) (e.g. "رَيْبَ ۛ"), attach it to the
    // preceding word (including the exact whitespace between them) inside a single
    // text node so the combining mark is never rendered alone in its own element.
    if (WAQF_ONLY_RX.test(tok) && out.length >= 2 && out[out.length - 1].isWs && out[out.length - 2].isWord) {
      const ws = out.pop();
      const prev = out.pop();
      const combined = prev.raw + ws.raw + tok;
      out.push({
        raw: combined,
        html: wrapWaqf(combined, info, isBn),
        isWs: false,
        isWord: true,
      });
      continue;
    }

    // Standard case: waqf sign is attached directly to the word (e.g. "رَيۡبَۛ").
    // Wrap the entire word in one text node inside <mark>.
    out.push({
      raw: tok,
      html: wrapWaqf(tok, info, isBn),
      isWs: false,
      isWord: true,
    });
  }

  return out.map((t) => t.html).join('');
}

export function detectWaqfNote(text) {
  const all = listWaqfStops(text).map((s) => s.info);
  return all.find((i) => i.cls === 'wq-sajdah') || all[0] || null;
}
