import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { VERSION } from '../js/config.js';
import en from '../js/i18n/en.js';
import bn from '../js/i18n/bn.js';
import { getBanglaTransliteration, sanitizeBanglaPron } from '../js/quran-reading/bn-translit.js';
import { scanBanglaData, scanBanglaUiJs } from '../scripts/check-bangla-text.mjs';

const ROOT = path.resolve(new URL('../', import.meta.url).pathname);
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const DEP_SIGNS = '\u09BE\u09BF\u09C0\u09C1\u09C2\u09C3\u09C7\u09C8\u09CB\u09CC';
const CONS_RX = /[\u0995-\u09B9\u09DC-\u09DF\u09CE]/;
const HASANTA = '\u09CD';
const NUKTA = '\u09BC';

function assertCleanBanglaPron(text, label) {
  assert.equal(typeof text, 'string', `${label}: must return string`);
  const s = text.normalize('NFC');
  assert.equal(s.includes('\u25CC'), false, `${label}: contains U+25CC dotted circle: ${s}`);
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (DEP_SIGNS.includes(ch)) {
      const prev = s[i - 1] || '';
      const prevOk = CONS_RX.test(prev) || (prev === NUKTA && i >= 2 && CONS_RX.test(s[i - 2]));
      assert.ok(prevOk, `${label}: orphan dependent sign U+${ch.codePointAt(0).toString(16)} at index ${i} in "${s}"`);
      assert.equal(DEP_SIGNS.includes(prev), false, `${label}: doubled dependent sign at index ${i} in "${s}"`);
    }
    if (ch === HASANTA) {
      const prev = s[i - 1] || '';
      const next = s[i + 1] || '';
      const isOya = prev === 'অ' && next === 'য';
      const prevCons = CONS_RX.test(prev) || (prev === NUKTA && i >= 2 && CONS_RX.test(s[i - 2]));
      const nextCons = CONS_RX.test(next);
      assert.ok(isOya || (prevCons && nextCons), `${label}: stray hasanta at index ${i} in "${s}"`);
    }
  }
}

test('0.28.0: VERSION, SW cache, css/upgrade-25.css ordering, and no dead LATIN_MULTI', () => {
  assert.equal(VERSION, '0.28.0');
  const html = read('index.html');
  assert.ok(html.indexOf('css/upgrade-25.css') > html.indexOf('css/upgrade-24.css'));
  const sw = read('service-worker.js');
  assert.ok(sw.includes("CACHE='muwazib-shell-0.28.0'"));
  assert.ok(sw.includes("'css/upgrade-25.css'"));
  assert.ok(sw.includes("'js/quran-reading/bn-translit.js'"));
  const m = sw.match(/FILES=\[([^\]]+)\]/);
  const files = [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
  for (const f of files) {
    if (f === './') continue;
    assert.ok(fs.existsSync(path.join(ROOT, f)), `SW file missing: ${f}`);
  }
  const src = read('js/quran-reading/bn-translit.js');
  assert.equal(src.includes('LATIN_MULTI'), false, 'dead LATIN_MULTI table must be removed');
  assert.equal(src.includes('reading aid'), true, 'reading aid disclaimer comment preserved');
});

test('0.28.0: required exact outputs (item 7)', () => {
  assert.equal(getBanglaTransliteration(2, 999, '', [['', 'yukhādiʿūna']]).text, 'ইয়ুখা-দি‘ঊন'.normalize('NFC'));
  assert.equal(getBanglaTransliteration(2, 999, '', [['', 'yakhdaʿūna']]).text, 'ইয়খদ‘ঊন'.normalize('NFC'));
  assert.equal(getBanglaTransliteration(2, 999, '', [['', 'yashʿurūna']]).text, 'ইয়শ‘উরূন'.normalize('NFC'));
  assert.equal(getBanglaTransliteration(2, 999, '', [['', 'alif-lam-meem']]).text, 'আলিফ-লম-মীম'.normalize('NFC'));

  const ar1 = getBanglaTransliteration(2, 999, 'يُخَٰدِعُونَ', null).text;
  assert.equal(ar1, 'ইয়ুখাদি‘ঊন'.normalize('NFC'));
  assert.equal(ar1.includes('আু'), false);
  assert.equal(ar1.includes('আূ'), false);
  assertCleanBanglaPron(ar1, 'ar:يُخَٰدِعُونَ');

  const ar2 = getBanglaTransliteration(2, 999, 'ءَامَنُوا۟', null).text;
  assert.ok(ar2.startsWith('আ'), `expected ءَامَنُوا۟ to start with আ, got ${ar2}`);
  assertCleanBanglaPron(ar2, 'ar:ءَامَنُوا۟');
});

test('0.28.0: sanitizeBanglaPron handles malformed inputs safely and never throws', () => {
  assert.equal(sanitizeBanglaPron(null), '');
  assert.equal(sanitizeBanglaPron(undefined), '');
  assert.equal(sanitizeBanglaPron(123), '123');
  assert.equal(sanitizeBanglaPron(''), '');
  assert.equal(sanitizeBanglaPron('া-মনূ'), 'আ-মনূ');
  assert.equal(sanitizeBanglaPron('ুলা-িক'), 'উলা-ইক');
  assert.equal(sanitizeBanglaPron('মেেম'), 'মেম');
  assert.equal(sanitizeBanglaPron('আ--লা'), 'আ-লা');
  assert.equal(sanitizeBanglaPron('ক\u25CCা'), 'কা');
  assert.equal(sanitizeBanglaPron('অ্যাঁ'), 'অ্যাঁ');
  assert.equal(sanitizeBanglaPron('‘্আ'), '‘আ');
  assert.equal(sanitizeBanglaPron('ক্'), 'ক');
  assert.equal(sanitizeBanglaPron('শইয়্‌’ইন'), 'শইয়’ইন');
  for (const bad of ['ািীুূৃেোৌ', '\u09CD\u09CD\u09CD', '\u25CC\u09BE\u09CD']) {
    assertCleanBanglaPron(sanitizeBanglaPron(bad), `sanitize(${bad})`);
  }
});

test('0.28.0: 60+ tricky word corpus (Latin & Arabic) produces zero orphan signs, stray hasantas, doubled signs, or U+25CC', () => {
  const latinCorpus = [
    'yukhādiʿūna', 'yakhdaʿūna', 'yashʿurūna', 'alif-lam-meem',
    'ʾāmanū', 'ʾulāʾika', 'sawāʾun', 'aʾanthum', 'waʾalā',
    'ʿaẓīmun', 'ʿayn', 'ʿalā', 'maraḍun', 'ghayri',
    'yakdhibūna', 'hādhā', 'qulūbihim', "bi-mu'minīna", "yu'minūna",
    "shay'in", "mu'minīna", 'yaʿlamūna', 'taʿqilūna', 'tuʿīdūna',
    'aʿūdhu', 'faʿūlun', 'saʿīdun', 'duʿāʾun', 'māʾun',
    'baʿda', 'qāla', 'raḥīm', 'allāh', 'īmānun',
    'ūlāʾika', 'īyāka', 'aa-manuu', 'karee-moon', 'rahoo-moon',
    'istighfār', 'subḥānallāh', 'alḥamdulillāh', 'lā-ilāha', 'mashāʾallāh',
    'inshāʾallāh', 'ʾibrāhīm', 'ʾismāʿīl', 'ʾīman', 'muʾmin',
    'bi-ʾidhnihi', 'fī-ʾanfusihim', 'ʿinda', 'ʿilmihī', 'nastaʿīnu',
  ];
  for (const w of latinCorpus) {
    const out = getBanglaTransliteration(2, 999, '', [['', w]]).text;
    assert.ok(out.length > 0, `latin:${w} should not be empty`);
    assertCleanBanglaPron(out, `latin:${w}`);
  }

  const arabicCorpus = [
    'يُخَٰدِعُونَ', 'ءَامَنُوا۟', 'أُو۟لَٰٓئِكَ', 'سَوَآءٌ', 'ءَأَنذَرْتَهُمْ',
    'وَعَلَىٰ', 'عَظِيمٌ', 'عَيْنٌ', 'عَلَىٰ', 'مَرَضٌ',
    'غَيْرِ', 'يَكْذِبُونَ', 'هَٰذَا', 'قُلُوبِهِمْ', 'بِمُؤْمِنِينَ',
    'يُؤْمِنُونَ', 'شَىْءٍ', 'مُؤْمِنِينَ', 'يَعْلَمُونَ', 'تَعْقِلُونَ',
    'أَعُوذُ', 'دُعَآءٌ', 'مَآءٌ', 'بَعْدَ', 'قَالَ',
    'ٱلرَّحِيمِ', 'ٱللَّهِ', 'إِيمَٰنٌ', 'إِيَّاكَ', 'نَسْتَعِينُ',
    'سُبْحَٰنَ', 'ٱلْحَمْدُ', 'إِبْرَٰهِيمَ', 'إِسْمَٰعِيلَ', 'بِإِذْنِهِۦ',
    'عِندَ', 'عِلْمِهِۦ', 'ٱلْعَٰلَمِينَ', 'مَٰلِكِ', 'ٱلدِّينِ',
    'ٱلصِّرَٰطَ', 'ٱلْمُسْتَقِيمَ', 'وَلَا', 'ٱلضَّآلِّينَ', 'قُلْ',
    'خَبِيرٌۢ', 'عَلِيمٌۖ', 'رَحِيمٌۚ', 'هُدًى', 'مِنْ',
  ];
  for (const w of arabicCorpus) {
    const out = getBanglaTransliteration(2, 999, w, null).text;
    assert.ok(out.length > 0, `arabic:${w} should not be empty`);
    assertCleanBanglaPron(out, `arabic:${w}`);
  }
  assert.ok(latinCorpus.length + arabicCorpus.length >= 60);
});

test('0.28.0: all CURATED_BN entries stay clean and unchanged in source (with NFC & 2:255 trailing hasanta verified)', () => {
  const src = read('js/quran-reading/bn-translit.js');
  const m = src.match(/const CURATED_BN = \{([\s\S]*?)\n\};/);
  assert.ok(m);
  const curated = Function(`return {${m[1]}};`)();
  const keys = Object.keys(curated);
  assert.equal(keys.length, 29);

  for (const k of keys) {
    const [s, a] = k.split(':').map(Number);
    const res = getBanglaTransliteration(s, a);
    assert.equal(res.curated, true);
    assertCleanBanglaPron(res.text, `CURATED_BN[${k}]`);
    if (k === '2:255') {
      // Rule 6(c): drops word-final hasanta in বিইযনিহ্। -> বিইযনিহ। while source CURATED_BN stays untouched
      assert.equal(res.text, curated[k].normalize('NFC').replace('বিইযনিহ্।', 'বিইযনিহ।'));
    } else {
      assert.equal(res.text, curated[k].normalize('NFC'));
    }
  }
});

test('0.28.0: continuous mode has no inline rd-flow-sub and Bangla CSS rules are enforced', () => {
  const view = read('js/quran-reading/view.js');
  assert.equal(view.includes('rd-flow-sub'), false);
  assert.equal(/<nav[\s>]/i.test(view), false);

  const css25 = read('css/upgrade-25.css');
  for (const needle of [
    '.rd-bn',
    '.rd-bn-tr',
    '.rd-tr-tag',
    "font-family: HS, 'Noto Sans Bengali', 'Hind Siliguri', sans-serif;",
    'line-height: 1.8;',
    'letter-spacing: normal;',
    'text-transform: none;',
    'text-align: start;',
    'overflow-wrap: anywhere;',
  ]) {
    assert.ok(css25.includes(needle), `css/upgrade-25.css missing: ${needle}`);
  }
});

test('0.28.0: BANGLA_TEXT_REPORT.md exists and scanner finds the 4 known hadith.json entries; UI JS has 0 broken issues', () => {
  const reportPath = path.join(ROOT, 'docs', 'BANGLA_TEXT_REPORT.md');
  assert.ok(fs.existsSync(reportPath), 'docs/BANGLA_TEXT_REPORT.md must exist');
  const report = fs.readFileSync(reportPath, 'utf8');

  const { findings } = scanBanglaData(ROOT);
  const hadithPaths = new Set(findings.filter((f) => f.file === 'data/hadith.json').map((f) => f.path));
  for (const expected of ['entries[67].bn', 'entries[250].bn', 'entries[293].bn', 'entries[326].bn']) {
    assert.ok(hadithPaths.has(expected), `scan must find data/hadith.json ${expected}`);
    assert.ok(report.includes(expected), `report must mention ${expected}`);
  }

  assert.equal(scanBanglaUiJs(ROOT).length, 0, 'UI JS must have 0 broken Bangla issues');
  assert.deepEqual(Object.keys(bn).sort(), Object.keys(en).sort());
});
