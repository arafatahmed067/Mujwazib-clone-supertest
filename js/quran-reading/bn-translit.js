/* ==========================================================================
   MUWAZIB 0.21.0 — Bangla Phonetic Transliteration & Waqf/Wasl Highlighter
   1. Curated readable Bangla pronunciations for Al-Fatihah & key short Surahs
   2. Rule-based Arabic-Uthmani -> Bangla phonetic converter for all other Ayahs
      (clearly labeled as a reading aid — never claimed as Tajweed-certified)
   3. Quranic Waqf & Wasl (الوقف والوصل / রুমূযে আওকাফ) sign highlighter so
      reciters see when an Ayah connects and when NOT to stop!
   ========================================================================== */

const CURATED_BN = {
  // Surah 1: Al-Fatihah
  '1:1': 'বিসমিল্লা-হির রাহমা-নির রাহীম।',
  '1:2': 'আলহামদু লিল্লা-হি রাব্বিল ‘আ-লামীন।',
  '1:3': 'আর-রাহমা-নির রাহীম।',
  '1:4': 'মা-লিকি ইয়াওমিদ্দীন।',
  '1:5': 'ইয়্যা-কা না‘বুদু ওয়া ইয়্যা-কা নাসতা‘ঈন।',
  '1:6': 'ইহদিনাস সিরা-ত্বাল মুস্তাক্বীম।',
  '1:7': 'সিরা-ত্বাল্লাযীনা আন‘আমতা ‘আলাইহিম, গাইরিল মাগদূবি ‘আলাইহিম ওয়ালাদ্দোয়া-ল্লীন।',
  // Ayat al-Kursi
  '2:255': 'আল্লা-হু লা- ইলা-হা ইল্লা- হুওয়াল হাইয়্যুল ক্বাইয়্যূম। লা- তা’খুযুহূ সিনাতুঁও ওয়ালা- নাওম। লাহূ মা- ফিস সামা-ওয়া-তি ওয়ামা- ফিল আরদ। মান যাল্লাযী ইয়াশফা‘উ ‘ইনদাহূ ইল্লা- বিইযনিহ্। ইয়া‘লামু মা- বাইনা আইদীহিম ওয়ামা- খালফাহুম, ওয়ালা- ইউহীতূনা বিশাইয়িম মিন ‘ইলমিহী ইল্লা- বিমা- শা-আ। ওয়াসি‘আ কুরসিয়্যুহুস সামা-ওয়া-তি ওয়াল আরদ। ওয়ালা- ইয়াউদুহূ হিফযুহুমা-, ওয়া হুওয়াল ‘আলিয়্যুল ‘আযীম।',
  // Surah 103: Al-Asr
  '103:1': 'ওয়াল ‘আসর।',
  '103:2': 'ইন্নাল ইনসা-না লাফী খুসর।',
  '103:3': 'ইল্লাল্লাযীনা আ-মানূ ওয়া ‘আমিলুস সা-লিহা-তি ওয়া তাওয়া-সাও বিলহাক্কি ওয়া তাওয়া-সাও বিসসবর।',
  // Surah 108: Al-Kawthar
  '108:1': 'ইন্না- আ‘ত্বাইনা-কাল কাওসার।',
  '108:2': 'ফাসাল্লি লিরাব্বিকা ওয়ানহার।',
  '108:3': 'ইন্না শা-নিআকা হুওয়াল আবতার।',
  // Surah 112: Al-Ikhlas
  '112:1': 'কুল হুওয়াল্লা-হু আহাদ।',
  '112:2': 'আল্লা-হুস সামাদ।',
  '112:3': 'লাম ইয়ালিদ ওয়া লাম ইউলাদ।',
  '112:4': 'ওয়া লাম ইয়াকুল্লাহূ কুফুওয়ান আহাদ।',
  // Surah 113: Al-Falaq
  '113:1': 'কুল আ‘ঊযু বিরাব্বিল ফালাক্ব।',
  '113:2': 'মিন শাররি মা- খালাক্ব।',
  '113:3': 'ওয়া মিন শাররি গা-সিক্বিন ইযা- ওয়াক্বাব।',
  '113:4': 'ওয়া মিন শাররিন নাফফা-সা-তি ফিল ‘উক্বাদ।',
  '113:5': 'ওয়া মিন শাররি হা-সিদিন ইযা- হাসাদ।',
  // Surah 114: An-Nas
  '114:1': 'কুল আ‘ঊযু বিরাব্বিন না-স।',
  '114:2': 'মালিকিন না-স।',
  '114:3': 'ইলা-হিন না-স।',
  '114:4': 'মিন শাররিল ওয়াসওয়া-সিল খান্না-স।',
  '114:5': 'আল্লাযী ইউওয়াসউইসু ফী সুদূরিন না-স।',
  '114:6': 'মিনাল জিন্নাতি ওয়ান্না-স।',
};

/* Maps standard Latin-phonetic transliteration (from Quran.com v4 words)
   into clean, readable Bengali script so every single Ayah gets natural syllables. */
const LATIN_MULTI = [
  ['sh', 'শ'], ['kh', 'খ'], ['gh', 'গ'], ['th', 'স'], ['dh', 'য'],
  ['ch', 'চ'], ['aa', 'আ-'], ['ee', 'ঈ'], ['oo', 'ঊ'],
  ['ḥ', 'হ'], ['ṣ', 'স'], ['ḍ', 'দ'], ['ṭ', 'ত্ব'], ['ẓ', 'য'],
  ['ā', 'া-'], ['ī', 'ী'], ['ū', 'ূ'], ['‘', '‘'], ['’', '’'],
];

const LATIN_CONSONANTS = {
  b: 'ব', t: 'ত', j: 'জ', h: 'হ', d: 'দ', r: 'র', z: 'য', s: 'স',
  f: 'ফ', q: 'ক্ব', k: 'ক', l: 'ল', m: 'ম', n: 'ন', w: 'ও', y: 'ইয়',
  p: 'প', g: 'গ', v: 'ভ',
};

/* Direct Arabic-Uthmani -> Bangla fallback when Latin translit isn't loaded yet */
const AR_CONS = {
  'ب': 'ব', 'ت': 'ত', 'ث': 'স', 'ج': 'জ', 'ح': 'হ', 'خ': 'খ',
  'د': 'দ', 'ذ': 'য', 'ر': 'র', 'ز': 'য', 'س': 'স', 'ش': 'শ',
  'ص': 'স', 'ض': 'দ', 'ط': 'ত্ব', 'ظ': 'য', 'ع': '‘আ', 'غ': 'গ',
  'ف': 'ফ', 'ق': 'ক্ব', 'ك': 'ক', 'ل': 'ল', 'م': 'ম', 'ن': 'ন',
  'ه': 'হ', 'و': 'ও', 'ي': 'ইয়', 'ى': 'া', 'ة': 'ত', 'ء': '’',
  'أ': 'আ', 'إ': 'ই', 'ؤ': 'উ', 'ئ': 'ই', 'آ': 'আ-', 'ا': 'া', 'ٱ': '',
};

const FATHA = '\u064E';
const DAMMA = '\u064F';
const KASRA = '\u0650';
const SHADDA = '\u0651';
const SUKUN = '\u0652';
const FATHATAN = '\u064B';
const DAMMATAN = '\u064C';
const KASRATAN = '\u064D';
const DAGGER = '\u0670';

function arabicWordToBangla(raw) {
  // Handle the sacred name Allah specially
  if (/^ٱ?للَّ?هِ?$/u.test(raw) || raw.includes('ٱللَّهِ') || raw.includes('اللَّهِ')) {
    if (raw.endsWith('ِ')) return 'ল্লাহি';
    if (raw.endsWith('ُ')) return 'ল্লাহু';
    return 'আল্লাহ';
  }
  const chars = [...raw].filter((ch) => !/[\u06D6-\u06ED\u0610-\u061A\u0653-\u0655\u06E5\u06E6]/.test(ch));
  let out = '';
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (ch === 'ا' || ch === 'ٱ' || ch === 'ى') {
      if (i === 0) out += 'আ';
      else out += 'া';
      continue;
    }
    if (ch === DAGGER) { out += 'া'; continue; }
    if (ch === FATHA) {
      if (out.endsWith('া') || out.endsWith('আ')) continue;
      continue; // inherent Bengali 'a/o'
    }
    if (ch === KASRA) { out += 'ি'; continue; }
    if (ch === DAMMA) { out += 'ু'; continue; }
    if (ch === FATHATAN) { out += 'ান'; continue; }
    if (ch === KASRATAN) { out += 'িন'; continue; }
    if (ch === DAMMATAN) { out += 'ুন'; continue; }
    if (ch === SUKUN) { out += '্‌'; continue; }
    if (ch === SHADDA) {
      const prev = chars[i - 1];
      if (AR_CONS[prev] && !['‘আ'].includes(AR_CONS[prev])) out += '্' + AR_CONS[prev];
      continue;
    }
    if (ch === 'و' && (chars[i - 1] === DAMMA)) { out = out.replace(/ু$/, '') + 'ূ'; continue; }
    if (ch === 'ي' && (chars[i - 1] === KASRA)) { out = out.replace(/ি$/, '') + 'ী'; continue; }
    if (AR_CONS[ch] !== undefined) out += AR_CONS[ch];
  }
  return out.replace(/্‌$/g, '').replace(/াা+/g, 'া');
}

function latinWordToBangla(word) {
  let w = String(word || '').toLowerCase().trim();
  if (!w) return '';
  // Quick sacred/common Quranic word polish
  const dict = {
    "bis'mi": 'বিসমি',
    'l-lahi': 'ল্লা-হি',
    'l-lahu': 'ল্লা-হু',
    'l-laha': 'ল্লা-হা',
    'allahu': 'আল্লা-হু',
    'allahi': 'আল্লা-হি',
    'allaha': 'আল্লা-হা',
    'l-raḥmāni': 'র-রাহমা-নি',
    'l-raḥīmi': 'র-রাহীমি',
    'l-ḥamdu': 'ল-হামদু',
    'lillahi': 'লিল্লা-হি',
    'rabbi': 'রাব্বি',
    'l-ʿālamīna': 'ল-‘আ-লামীন',
    'māliki': 'মা-লিকি',
    'yawmi': 'ইয়াওমি',
    'l-dīni': 'দ্দীন',
    'iyyāka': 'ইয়্যা-কা',
    'naʿbudu': 'না‘বুদু',
    'wanastaʿīnu': 'ওয়া নাসতা‘ঈন',
    "ih'dinā": 'ইহদিনা',
    'l-ṣirāṭa': 'স-সিরা-ত্বা',
    "l-mus'taqīma": 'ল-মুস্তাক্বীম',
    'wa': 'ওয়া', 'fī': 'ফী', 'min': 'মিন', 'ilā': 'ইলা-',
    'ʿalā': '‘আলা-', 'lā': 'লা-', 'mā': 'মা-', 'hum': 'হুম',
    'inna': 'ইন্না', 'innā': 'ইন্না-', 'illā': 'ইল্লা-',
    'alladhīna': 'আল্লাযীনা', 'yaqūlūna': 'ইয়াকূলূনা',
    'qul': 'কুল', 'huwa': 'হুওয়া', 'hiya': 'হিয়া',
    'bi': 'বি', 'li': 'লি', 'la': 'লা', 'an': 'আন',
    'ayyuhā': 'আইয়্যুহা-', 'yā': 'ইয়া-', 'dhālika': 'যা-লিকা',
  };
  if (dict[w]) return dict[w];

  w = w.replace(/^l-/, 'ল-').replace(/ʿ/g, '‘').replace(/'/g, '');
  let out = '';
  for (let i = 0; i < w.length; i++) {
    const two = w.slice(i, i + 2);
    if (two === 'sh') { out += 'শ'; i++; continue; }
    if (two === 'kh') { out += 'খ'; i++; continue; }
    if (two === 'gh') { out += 'গ'; i++; continue; }
    if (two === 'dh') { out += 'য'; i++; continue; }
    if (two === 'th') { out += 'স'; i++; continue; }
    const ch = w[i];
    if (ch === 'ā') out += i === 0 ? 'আ-' : 'া-';
    else if (ch === 'ī') out += i === 0 ? 'ঈ' : 'ী';
    else if (ch === 'ū') out += i === 0 ? 'ঊ' : 'ূ';
    else if (ch === 'a') out += i === 0 ? 'আ' : '';
    else if (ch === 'i') out += i === 0 ? 'ই' : 'ি';
    else if (ch === 'u') out += i === 0 ? 'উ' : 'ু';
    else if (ch === 'ḥ') out += 'হ';
    else if (ch === 'ṣ') out += 'স';
    else if (ch === 'ḍ') out += 'দ';
    else if (ch === 'ṭ') out += 'ত্ব';
    else if (ch === 'ẓ') out += 'য';
    else if (ch === 'o' || ch === 'e') out += ch === 'o' ? 'ো' : 'ে';
    else if (LATIN_CONSONANTS[ch]) out += LATIN_CONSONANTS[ch];
    else if (ch === '-' || ch === '‘') out += ch;
  }
  return out;
}

export function getBanglaTransliteration(surah, ayah, arabicText = '', wordsArr = null) {
  const key = `${surah}:${ayah}`;
  if (CURATED_BN[key]) return { text: CURATED_BN[key], curated: true };

  if (Array.isArray(wordsArr) && wordsArr.length) {
    const mapped = wordsArr
      .map((w) => latinWordToBangla(w[1] || ''))
      .filter(Boolean)
      .join(' ');
    if (mapped) return { text: mapped, curated: false };
  }

  if (arabicText) {
    const tokens = arabicText.trim().split(/\s+/);
    const mapped = tokens.map(arabicWordToBangla).filter(Boolean).join(' ');
    if (mapped) return { text: mapped, curated: false };
  }
  return { text: '', curated: false };
}

/* ==========================================================================
   Quranic Waqf & Wasl (রুমূযে আওকাফ / Stopping & Continuing Signs) Highlighter
   Highlights official Uthmani pause/continue markers so reciters immediately
   spot where an Ayah connects and should NOT be stopped!
   ========================================================================== */
export const WAQF_GUIDE = [
  { ch: '\u06D9', sym: 'لا', cls: 'wq-la', en: 'Do NOT stop (La Taqf) — connected to next phrase/Ayah', bn: 'থামবেন না (লা) — পরের অংশের সাথে সংযুক্ত' },
  { ch: '\u06D6', sym: 'صلے', cls: 'wq-wasl', en: 'Continue is better (Al-Wasl Awla)', bn: 'একটানা পড়ে যাওয়া উত্তম (সল্লা)' },
  { ch: '\u06D7', sym: 'قلے', cls: 'wq-waqf', en: 'Stopping is better (Al-Waqf Awla)', bn: 'থামা উত্তম (কল্লা)' },
  { ch: '\u06D8', sym: 'مـ', cls: 'wq-lazim', en: 'Mandatory stop (Waqf Lazim)', bn: 'অবশ্যই থামুন (ওয়াকফে লাযিম)' },
  { ch: '\u06DA', sym: 'ج', cls: 'wq-jaiz', en: 'Permissible stop (Waqf Ja’iz)', bn: 'থামা বা চলা উভয়ই জায়েয (জীম)' },
  { ch: '\u06DB', sym: 'ۛ', cls: 'wq-muanaqa', en: 'Embracing stop — pause at one of the two, not both', bn: 'মুআনাকা — দুটির যেকোনো একটিতে থামুন' },
  { ch: '\u06E9', sym: '۩', cls: 'wq-sajdah', en: 'Sajdah verse (Prostration of recitation)', bn: 'সিজদার আয়াত (তেলাওয়াতে সিজদা)' },
];

const WAQF_MAP = new Map(WAQF_GUIDE.map((w) => [w.ch, w]));
const WAQF_RX = /([\u06D6\u06D7\u06D8\u06D9\u06DA\u06DB\u06DC\u06E9])/g;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function formatArabicWithWaqf(text, highlight = true, isBn = false) {
  if (!highlight) return esc(text);
  const parts = String(text ?? '').split(WAQF_RX);
  return parts
    .map((part) => {
      const info = WAQF_MAP.get(part);
      if (!info) return esc(part);
      const tip = isBn ? info.bn : info.en;
      return `<mark class="wq-mark ${info.cls}" title="${esc(tip)}" aria-label="${esc(tip)}">${esc(part)}</mark>`;
    })
    .join('');
}

export function detectWaqfNote(text) {
  if (!text) return null;
  if (text.includes('\u06E9')) return WAQF_MAP.get('\u06E9');
  if (text.includes('\u06D9')) return WAQF_MAP.get('\u06D9');
  if (text.includes('\u06D6')) return WAQF_MAP.get('\u06D6');
  return null;
}
