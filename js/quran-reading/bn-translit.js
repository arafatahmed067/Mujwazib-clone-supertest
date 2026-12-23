/* ==========================================================================
   MUWAZIB 0.25.1 — Bangla Phonetic Transliteration & Waqf/Wasl Highlighter
   1. Curated readable Bangla pronunciations for Al-Fatihah & key short Surahs
   2. Rule-based Latin & Arabic-Uthmani -> Bangla phonetic converter for all other
      Ayahs (clearly labeled as a reading aid — never claimed as Tajweed-certified)
   3. Shared emitVowel() helper and sanitizeBanglaPron() safety net guaranteeing
      zero orphan vowel signs, stray hasantas, doubled signs, or U+25CC
   4. Quranic Waqf & Wasl (الوقف والوصل / রুমূযে আওকাফ) sign highlighter so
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

const BN_DEP_TO_IND = {
  '\u09BE': 'আ', // া
  '\u09BF': 'ই', // ি
  '\u09C0': 'ঈ', // ী
  '\u09C1': 'উ', // ু
  '\u09C2': 'ঊ', // ূ
  '\u09C3': 'ঋ', // ৃ
  '\u09C7': 'এ', // ে
  '\u09CB': 'ও', // ো
  '\u09CC': 'ঔ', // ৌ
};

const VOWEL_FORMS = {
  a: ['\u09BE', 'আ'],
  i: ['\u09BF', 'ই'],
  ii: ['\u09C0', 'ঈ'],
  u: ['\u09C1', 'উ'],
  uu: ['\u09C2', 'ঊ'],
  ri: ['\u09C3', 'ঋ'],
  e: ['\u09C7', 'এ'],
  o: ['\u09CB', 'ও'],
  au: ['\u09CC', 'ঔ'],
};

const BN_CONS_SINGLE = /[\u0995-\u09B9\u09DC-\u09DF\u09CE]/;
const BN_CONS_END = /(?:[\u0995-\u09B9]\u09BC|[\u0995-\u09B9\u09DC-\u09DF\u09CE])$/;
const BN_DEP_VOWEL_RX = /[\u09BE-\u09C3\u09C7\u09C8\u09CB\u09CC]/;
const BN_IND_VOWEL_RX = /[\u0985-\u0994]/;
const HASANTA = '\u09CD';
const NUKTA = '\u09BC';
const DOTTED_CIRCLE = '\u25CC';

function endsWithBnConsonant(str) {
  return BN_CONS_END.test(str);
}

function endsWithAnyBnVowel(str) {
  if (!str) return false;
  const last = str[str.length - 1];
  return BN_DEP_VOWEL_RX.test(last) || BN_IND_VOWEL_RX.test(last);
}

function startsWithBnConsonant(str, idx) {
  if (idx >= str.length) return false;
  return BN_CONS_SINGLE.test(str[idx]);
}

/**
 * Shared vowel emitter for both Latin and Arabic converters.
 * - After a Bangla consonant (including nukta য়), writes the dependent sign.
 * - Otherwise (start of word, after ‘/’, hyphen, independent vowel, or another
 *   dependent vowel sign), writes the independent letter (never a second sign).
 */
function emitVowel(out, vowelKey) {
  const pair = VOWEL_FORMS[vowelKey];
  if (!pair) return '';
  if (endsWithBnConsonant(out)) return pair[0];
  return pair[1];
}

/**
 * Final safety net for every Bangla pronunciation string.
 * (a) normalises to NFC
 * (b) converts any dependent vowel sign without a preceding consonant to its independent letter
 * (c) drops a hasanta that is not between two consonants (keeps valid "অ্যা")
 * (d) collapses doubled dependent vowel signs and doubled hyphens
 * (e) removes U+25CC (dotted circle)
 * (f) never throws and always returns a string
 */
export function sanitizeBanglaPron(text) {
  try {
    if (text === null || text === undefined) return '';
    const src = String(text).normalize('NFC').replaceAll(DOTTED_CIRCLE, '');
    if (!src) return '';

    let out = '';
    for (let i = 0; i < src.length; i++) {
      const ch = src[i];

      if (ch === HASANTA) {
        const prev = out ? out[out.length - 1] : '';
        const next = src[i + 1] || '';
        const isOya = prev === 'অ' && next === 'য';
        const isBetweenCons = endsWithBnConsonant(out) && startsWithBnConsonant(src, i + 1);
        if (isOya || isBetweenCons) out += ch;
        else if (next === '\u200C' || next === '\u200D') i++;
        continue;
      }

      if (BN_DEP_VOWEL_RX.test(ch)) {
        const last = out ? out[out.length - 1] : '';
        if (last && BN_DEP_VOWEL_RX.test(last)) {
          // Drop consecutive second dependent vowel sign
          continue;
        }
        if (endsWithBnConsonant(out)) {
          out += ch;
        } else if (BN_DEP_TO_IND[ch]) {
          out += BN_DEP_TO_IND[ch];
        }
        continue;
      }

      if (ch === '-' && out.endsWith('-')) {
        continue;
      }

      out += ch;
    }

    return out.replace(/--+/g, '-');
  } catch {
    return '';
  }
}

const LATIN_CONSONANTS = {
  b: 'ব', t: 'ত', j: 'জ', h: 'হ', d: 'দ', r: 'র', z: 'য', s: 'স',
  f: 'ফ', q: 'ক্ব', k: 'ক', l: 'ল', m: 'ম', n: 'ন', w: 'ও', y: 'ইয়',
  p: 'প', g: 'গ', v: 'ভ',
};

const LATIN_VOWEL_CHARS = new Set(['a', 'i', 'u', 'ā', 'ī', 'ū', 'e', 'o']);

/* Direct Arabic-Uthmani -> Bangla fallback when Latin translit isn't loaded yet */
const AR_CONS = {
  'ب': 'ব', 'ت': 'ত', 'ث': 'স', 'ج': 'জ', 'ح': 'হ', 'خ': 'খ',
  'د': 'দ', 'ذ': 'য', 'ر': 'র', 'ز': 'য', 'س': 'স', 'ش': 'শ',
  'ص': 'স', 'ض': 'দ', 'ط': 'ত্ব', 'ظ': 'য', 'ع': '‘', 'غ': 'গ',
  'ف': 'ফ', 'ق': 'ক্ব', 'ك': 'ক', 'ل': 'ল', 'م': 'ম', 'ن': 'ন',
  'ه': 'হ', 'و': 'ও', 'ي': 'ইয়', 'ة': 'ত',
};

const AR_PURE_SHADDA_CONS = new Set([
  'ব', 'ত', 'স', 'জ', 'হ', 'খ', 'দ', 'য', 'র', 'শ', 'গ', 'ফ', 'ক', 'ল', 'ম', 'ন',
]);

const FATHA = '\u064E';
const DAMMA = '\u064F';
const KASRA = '\u0650';
const SHADDA = '\u0651';
const SUKUN = '\u0652';
const FATHATAN = '\u064B';
const DAMMATAN = '\u064C';
const KASRATAN = '\u064D';
const DAGGER = '\u0670';
const AR_HAMZA_FORMS = new Set(['ء', 'أ', 'إ', 'ؤ', 'ئ']);
const AR_COMBINING_MARKS = /[\u064B-\u0655\u0670]/;

function nextBaseArabicChar(chars, fromIdx) {
  for (let j = fromIdx + 1; j < chars.length; j++) {
    if (!AR_COMBINING_MARKS.test(chars[j])) return chars[j];
  }
  return '';
}

function arabicWordToBangla(raw) {
  // Handle the sacred name Allah specially
  if (/^ٱ?للَّ?هِ?$/u.test(raw) || raw.includes('ٱللَّهِ') || raw.includes('اللَّهِ')) {
    if (raw.endsWith('ِ')) return 'ল্লাহি';
    if (raw.endsWith('ُ')) return 'ল্লাহু';
    return 'আল্লাহ';
  }
  // Keep rounded zero marker (\u06DF) check for silent plural alif / silent waw before stripping
  const stripped = [];
  const rawChars = [...raw];
  for (let i = 0; i < rawChars.length; i++) {
    const ch = rawChars[i];
    if (ch === '\u06DF' && stripped.length) {
      stripped[stripped.length - 1] = { ch: stripped[stripped.length - 1].ch, silent: true };
      continue;
    }
    if (/[\u06D6-\u06ED\u0610-\u061A\u0653-\u0655\u06E5\u06E6\u0640]/.test(ch)) continue;
    stripped.push({ ch, silent: false });
  }
  const chars = stripped.map((x) => x.ch);
  const silentFlags = stripped.map((x) => x.silent);
  let out = '';

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const prev = chars[i - 1] || '';
    const next = chars[i + 1] || '';
    const isSilent = silentFlags[i];

    if (isSilent && (ch === 'ا' || ch === 'و' || ch === 'ي' || ch === 'ى')) {
      continue;
    }

    if (ch === 'آ') {
      out += emitVowel(out, 'a') + (out ? '-' : '');
      continue;
    }

    if (AR_HAMZA_FORMS.has(ch)) {
      const atStart = !out;
      if (atStart) {
        // No apostrophe at start of word; let following vowel mark supply the independent letter
        if (next === FATHA || next === KASRA || next === DAMMA || next === DAGGER) continue;
        if (ch === 'إ') out += 'ই';
        else if (ch === 'ؤ') out += 'উ';
        else if (ch === 'ئ') out += 'ই';
        else out += 'আ';
      } else {
        out += '’';
        // Following vowel mark will emit an independent vowel via emitVowel
      }
      continue;
    }

    if (ch === 'ا' || ch === 'ٱ' || ch === 'ى') {
      if (ch === 'ى' && next === SUKUN) {
        out += 'ইয়';
        continue;
      }
      if (!out) {
        if (next === FATHA || next === KASRA || next === DAMMA || next === DAGGER) continue;
        out += 'আ';
      } else if (
        (ch === 'ا' || ch === 'ٱ') &&
        prev === 'و' &&
        (out.endsWith('\u09C2') || out.endsWith('ঊ'))
      ) {
        // Silent alif al-wiqayah after plural waw (e.g. ءَامَنُوا۟)
        continue;
      } else if (endsWithAnyBnVowel(out)) {
        // Alif following an already-emitted vowel (e.g. ءَا -> আ) does not double the vowel
        continue;
      } else {
        out += emitVowel(out, 'a');
      }
      continue;
    }

    if (ch === DAGGER) {
      if (!endsWithAnyBnVowel(out)) out += emitVowel(out, 'a');
      continue;
    }

    if (ch === FATHA) {
      if (!out || out.endsWith('‘') || out.endsWith('’') || out.endsWith('-')) {
        out += emitVowel(out, 'a');
      }
      // After a Bangla consonant, fatha is inherent (or lengthened by a following alif/dagger)
      continue;
    }

    if (ch === KASRA) {
      out += emitVowel(out, 'i');
      continue;
    }

    if (ch === DAMMA) {
      out += emitVowel(out, 'u');
      continue;
    }

    if (ch === FATHATAN) {
      if (!endsWithAnyBnVowel(out)) out += emitVowel(out, 'a');
      out += 'ন';
      continue;
    }

    if (ch === KASRATAN) {
      out += emitVowel(out, 'i') + 'ন';
      continue;
    }

    if (ch === DAMMATAN) {
      out += emitVowel(out, 'u') + 'ন';
      continue;
    }

    if (ch === SUKUN) {
      // Only emit hasanta strictly between two consonants
      const nb = nextBaseArabicChar(chars, i);
      const nbBn = AR_CONS[nb] || '';
      if (endsWithBnConsonant(out) && nbBn && BN_CONS_SINGLE.test(nbBn[0])) {
        out += HASANTA;
      }
      continue;
    }

    if (ch === SHADDA) {
      const mapped = AR_CONS[prev] || '';
      if (endsWithBnConsonant(out) && AR_PURE_SHADDA_CONS.has(mapped)) {
        out += HASANTA + mapped;
      }
      continue;
    }

    if (ch === 'و' && prev === DAMMA) {
      if (out.endsWith('\u09C1')) out = out.slice(0, -1) + '\u09C2';
      else if (out.endsWith('উ')) out = out.slice(0, -1) + 'ঊ';
      else out += emitVowel(out, 'uu');
      continue;
    }

    if (ch === 'ي' && prev === KASRA) {
      if (out.endsWith('\u09BF')) out = out.slice(0, -1) + '\u09C0';
      else if (out.endsWith('ই')) out = out.slice(0, -1) + 'ঈ';
      else out += emitVowel(out, 'ii');
      continue;
    }

    if (ch === 'و' && (next === FATHA || next === KASRA || next === DAMMA || next === DAGGER || next === FATHATAN || next === KASRATAN || next === DAMMATAN)) {
      out += 'ওয়';
      continue;
    }

    if (AR_CONS[ch] !== undefined) {
      out += AR_CONS[ch];
    }
  }

  return sanitizeBanglaPron(out);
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
  if (dict[w]) return sanitizeBanglaPron(dict[w]);

  w = w
    .replace(/^l-/, 'ল-')
    .replace(/ʿ/g, '‘')
    .replace(/[ʾʼ']/g, '’');

  let out = '';
  for (let i = 0; i < w.length; i++) {
    const two = w.slice(i, i + 2);
    if (two === 'sh') { out += 'শ'; i++; continue; }
    if (two === 'kh') { out += 'খ'; i++; continue; }
    if (two === 'gh') { out += 'গ'; i++; continue; }
    if (two === 'dh') { out += 'য'; i++; continue; }
    if (two === 'th') { out += 'স'; i++; continue; }
    if (two === 'ch') { out += 'চ'; i++; continue; }
    if (two === 'aa') { out += emitVowel(out, 'a') + '-'; i++; continue; }
    if (two === 'ee') { out += emitVowel(out, 'ii'); i++; continue; }
    if (two === 'oo') { out += emitVowel(out, 'uu'); i++; continue; }

    const ch = w[i];
    const next = w[i + 1] || '';

    if (ch === '’') {
      // Hamza at start of word (or right after an original hyphen separator) emits no apostrophe
      if (i === 0 || w[i - 1] === '-') continue;
      out += '’';
      continue;
    }

    if (ch === '‘' || ch === '-') {
      if (ch === '-' && out.endsWith('-')) continue;
      out += ch;
      continue;
    }

    if (ch === 'ā') { out += emitVowel(out, 'a') + '-'; continue; }
    if (ch === 'ī') { out += emitVowel(out, 'ii'); continue; }
    if (ch === 'ū') { out += emitVowel(out, 'uu'); continue; }
    if (ch === 'a') {
      // Short 'a' is inherent after a Bangla consonant; write independent 'আ' when there is no consonant carrier
      if (!out || out.endsWith('‘') || out.endsWith('’') || out.endsWith('-') || endsWithAnyBnVowel(out)) {
        out += emitVowel(out, 'a');
      }
      continue;
    }
    if (ch === 'i') { out += emitVowel(out, 'i'); continue; }
    if (ch === 'u') { out += emitVowel(out, 'u'); continue; }
    if (ch === 'e') { out += emitVowel(out, 'e'); continue; }
    if (ch === 'o') { out += emitVowel(out, 'o'); continue; }

    if (ch === 'ḥ') { out += 'হ'; continue; }
    if (ch === 'ṣ') { out += 'স'; continue; }
    if (ch === 'ḍ') { out += 'দ'; continue; }
    if (ch === 'ṭ') { out += 'ত্ব'; continue; }
    if (ch === 'ẓ') { out += 'য'; continue; }

    if (ch === 'w' && LATIN_VOWEL_CHARS.has(next)) {
      const afterV = w[i + 2] || '';
      if (next === 'a' && (afterV === '’' || afterV === '‘' || afterV === '-' || afterV === '')) {
        out += 'ওয়া';
        i++;
        continue;
      }
      out += 'ওয়';
      continue;
    }

    if (LATIN_CONSONANTS[ch]) {
      out += LATIN_CONSONANTS[ch];
    }
  }

  return sanitizeBanglaPron(out);
}

export function getBanglaTransliteration(surah, ayah, arabicText = '', wordsArr = null) {
  const key = `${surah}:${ayah}`;
  if (CURATED_BN[key]) return { text: sanitizeBanglaPron(CURATED_BN[key]), curated: true };

  if (Array.isArray(wordsArr) && wordsArr.length) {
    const mapped = wordsArr
      .map((w) => latinWordToBangla(w[1] || ''))
      .filter(Boolean)
      .join(' ');
    if (mapped) return { text: sanitizeBanglaPron(mapped), curated: false };
  }

  if (arabicText) {
    const tokens = arabicText.trim().split(/\s+/);
    const mapped = tokens.map(arabicWordToBangla).filter(Boolean).join(' ');
    if (mapped) return { text: sanitizeBanglaPron(mapped), curated: false };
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
