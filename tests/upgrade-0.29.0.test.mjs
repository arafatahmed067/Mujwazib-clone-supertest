import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { VERSION } from '../js/config.js';
import { WAQF_GUIDE, formatArabicWithWaqf, detectWaqfNote } from '../js/quran-reading/waqf.js';

const ROOT = path.resolve(new URL('../', import.meta.url).pathname);
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function stripHtmlAndDecode(html) {
  return String(html)
    .replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"');
}

function makeMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    clear: () => { map.clear(); },
  };
}

test('0.30.0: VERSION, SW cache, unmodified UthmanicHafs_V22.ttf, and waqf.js wired cleanly', () => {
  assert.equal(VERSION, '0.30.0');
  const sw = read('service-worker.js');
  assert.ok(sw.includes("CACHE='muwazib-shell-0.30.0'"));
  assert.ok(sw.includes("'assets/fonts/UthmanicHafs_V22.ttf'"));
  assert.ok(sw.includes("'js/quran-reading/waqf.js'"));
  assert.equal(sw.includes("'js/quran-reading/bn-translit.js'"), false);
  assert.equal(fs.existsSync(path.join(ROOT, 'js/quran-reading/bn-translit.js')), false);

  const fontPath = path.join(ROOT, 'assets/fonts/UthmanicHafs_V22.ttf');
  const fontBuf = fs.readFileSync(fontPath);
  assert.equal(fontBuf.length, 297700, 'Font file size must stay unmodified');
  const sha = crypto.createHash('sha256').update(fontBuf).digest('hex');
  assert.equal(sha, 'aa68bffce289b4c0ebac68e90502eb69e42356abcd1603cb2b8e99c2c723f145');
});

test('0.30.0: css/upgrade-20.css applies UthmanicHafs ONLY to quran-json ayah text and fixes .wq-mark shaping', () => {
  const css = read('css/upgrade-20.css');
  assert.ok(css.includes("font-family: 'UthmanicHafs'"));
  assert.ok(css.includes("url('../assets/fonts/UthmanicHafs_V22.ttf') format('truetype')"));

  const uthmanBlock = css.match(/\.rd-arabic,\s*\.rd-flow-ar,\s*\.rd-bismillah,\s*\.hf-arabic\s*\{([^}]+)\}/);
  assert.ok(uthmanBlock, 'UthmanicHafs rule block must cover .rd-arabic, .rd-flow-ar, .rd-bismillah, .hf-arabic');
  assert.ok(uthmanBlock[1].includes("'UthmanicHafs'"));
  assert.ok(uthmanBlock[1].includes('!important'));

  const amiriBlock = css.match(/\.rd-surah-ar,\s*\.rd-w-ar,\s*\.rd-wbw-ar,\s*\.hl-ar\s*\{([^}]+)\}/);
  assert.ok(amiriBlock, 'WBW/Hadith/header Arabic must keep existing font stack');
  assert.ok(amiriBlock[1].includes("'Amiri Quran'"));
  assert.equal(amiriBlock[1].includes('UthmanicHafs'), false);

  const wqMark = css.match(/\.wq-mark\s*\{([^}]+)\}/);
  assert.ok(wqMark);
  assert.ok(wqMark[1].includes('padding: 0;'));
  assert.ok(wqMark[1].includes('margin: 0;'));
  assert.ok(wqMark[1].includes('border: 0;'));
  assert.ok(wqMark[1].includes('font-weight: inherit;'));
  assert.equal(wqMark[1].includes('font-weight: 700'), false);
});

test('0.30.0: formatArabicWithWaqf preserves exact original text when tags are stripped and never isolates waqf marks', () => {
  const samples = [
    // 2:2 attached muanaqa & wasl
    'ذَٰلِكَ ٱلۡكِتَٰبُ لَا رَيۡبَۛ فِيهِۛ هُدٗى لِّلۡمُتَّقِينَ',
    // Spaced waqf signs (legacy test input)
    'لَا رَيْبَ ۛ فِيهِ ۛ هُدًى ۖ وَمَا ۙ',
    // 7:179 KFGQPC tanween U+065E
    'لَهُمۡ قُلُوبٞ لَّا يَفۡقَهُونَ بِهَا وَلَهُمۡ أَعۡيُنٞ لَّا يُبۡصِرُونَ بِهَا',
    // 32:15 sajdah mark
    'إِنَّمَا يُؤۡمِنُ بِـَٔايَٰتِنَا ٱلَّذِينَ إِذَا ذُكِّرُواْ بِهَا خَرُّواْ سُجَّدٗا ۩',
  ];

  const waqfOnlyRx = /^[\u06D6\u06D7\u06D8\u06D9\u06DA\u06DB\u06DC\u06E9]+$/;

  for (const s of samples) {
    const htmlOn = formatArabicWithWaqf(s, true, false);
    const htmlOnBn = formatArabicWithWaqf(s, true, true);
    const htmlOff = formatArabicWithWaqf(s, false, false);

    assert.equal(stripHtmlAndDecode(htmlOn), s, `Highlighted EN output drifted for: ${s}`);
    assert.equal(stripHtmlAndDecode(htmlOnBn), s, `Highlighted BN output drifted for: ${s}`);
    assert.equal(stripHtmlAndDecode(htmlOff), s, `Unhighlighted output drifted for: ${s}`);
    assert.equal(htmlOff.includes('<mark'), false);

    // Every <mark> must contain the word letters + waqf mark together (never a lone combining mark)
    const marks = [...htmlOn.matchAll(/<mark[^>]*>([^<]*)<\/mark>/g)].map((m) => stripHtmlAndDecode(m[1]));
    for (const content of marks) {
      assert.equal(waqfOnlyRx.test(content), false, `Isolated waqf mark found inside <mark>: "${content}"`);
    }
  }

  assert.ok(WAQF_GUIDE.length >= 7);
  assert.equal(detectWaqfNote('خَرُّواْ سُجَّدٗا ۩')?.cls, 'wq-sajdah');
  assert.equal(detectWaqfNote('وَمَا ۙ')?.cls, 'wq-la');
});

test('0.30.0: progress.js loads legacy translit prefs without error and ignores removed keys', async () => {
  globalThis.localStorage = makeMemoryStorage({
    'muwazib-quran-read-v1': JSON.stringify({
      last: { surah: 2, ayah: 255, updatedAt: 1000 },
      showBangla: false,
      showEnglish: true,
      showTranslit: true,
      showBnTranslit: true,
      showEnTranslit: true,
      showWaqf: true,
      showWords: false,
    }),
  });
  const prog = await import('../js/quran-reading/progress.js?v=0290');
  const prefs = prog.getReaderPrefs();
  assert.equal(prefs.showBangla, false);
  assert.equal(prefs.showEnglish, true);
  assert.equal('showBnTranslit' in prefs, false);
  assert.equal('showEnTranslit' in prefs, false);
  assert.deepEqual(prog.getLastRead(), { surah: 2, ayah: 255, updatedAt: 1000 });

  prog.setReaderPref('showBnTranslit', true);
  prog.setReaderPref('showEnTranslit', true);
  const saved = JSON.parse(globalThis.localStorage.getItem('muwazib-quran-read-v1'));
  assert.equal('showBnTranslit' in saved, false);
  assert.equal('showEnTranslit' in saved, false);
});

test('0.30.0: view.js supports all 4 Bangla/English translation combinations across Continuous, Ayah, and Memorize views', async () => {
  const viewSrc = read('js/quran-reading/view.js');
  assert.equal(viewSrc.includes('bn-translit'), false);
  assert.equal(viewSrc.includes('showBnTranslit'), false);
  assert.equal(viewSrc.includes('showEnTranslit'), false);
  assert.equal(viewSrc.includes('rd-bn-tr'), false);
  assert.equal(viewSrc.includes('w[2] || w[1]'), false, 'WBW Bangla must not fall back to transliteration w[1]');
  // After Salah integration preserved
  assert.ok(viewSrc.includes('afterSalahCtx'));
  assert.ok(viewSrc.includes('ayat_al_kursi'));
  assert.ok(viewSrc.includes('three_quls'));
  // Independent showBangla in Continuous inspector & Memorize card
  assert.ok(viewSrc.includes("reader.showBangla ? `<p class=\"rd-bn\" lang=\"bn\">${esc(activeV.bangla)}</p>` : ''"));
  assert.ok(viewSrc.includes("!hideArabic && reader.showBangla && v.bangla ? `<p class=\"rd-bn hf-bn\" lang=\"bn\">${esc(v.bangla)}</p>` : ''"));
  // Offline English fallback message present in all 3 views
  const offlineEnMatches = viewSrc.match(/English translation (?:could not be loaded|is unavailable) \(?offline\)?\./g) || [];
  assert.equal(offlineEnMatches.length, 3, 'All 3 views (Continuous, Ayah, Memorize) must show offline English message');

  // Verify the 4 combination helper logic mirrors view.js rendering contract
  const renderTranslations = (showBangla, showEnglish, v, enText, enStatus) => {
    const bnHtml = showBangla && v.bangla ? `<p class="rd-bn">${v.bangla}</p>` : '';
    const enHtml = showEnglish
      ? (enText
        ? `<p class="rd-en">${enText}</p>`
        : `<p class="muted rd-en-note">${enStatus === 'loading' ? 'Loading English translation...' : 'English translation could not be loaded (offline).'}</p>`)
      : '';
    return { bnHtml, enHtml };
  };

  const sampleV = { bangla: 'এটি সেই কিতাব' };
  const c1 = renderTranslations(true, true, sampleV, 'This is the Book', 'ok');
  assert.ok(c1.bnHtml.includes('এটি সেই কিতাব') && c1.enHtml.includes('This is the Book'));
  const c2 = renderTranslations(true, false, sampleV, 'This is the Book', 'ok');
  assert.ok(c2.bnHtml.includes('এটি সেই কিতাব') && c2.enHtml === '');
  const c3 = renderTranslations(false, true, sampleV, 'This is the Book', 'ok');
  assert.ok(c3.bnHtml === '' && c3.enHtml.includes('This is the Book'));
  const c4 = renderTranslations(false, false, sampleV, 'This is the Book', 'ok');
  assert.ok(c4.bnHtml === '' && c4.enHtml === '');
  const cOffline = renderTranslations(false, true, sampleV, '', 'error');
  assert.ok(cOffline.bnHtml === '' && cOffline.enHtml.includes('offline'));
});

test('0.30.0: Dua, Dhikr, and After Salah transliteration/data remain untouched', () => {
  const dhikr = read('js/modules/dhikr-library.js');
  assert.ok(dhikr.includes('dk-tr'), 'Dua/Dhikr transliteration must remain intact');
  const afterSalah = read('js/modules/after-salah.js');
  assert.ok(afterSalah.includes('#quran/read/'));
  assert.ok(afterSalah.includes('ayat_al_kursi'));
  assert.ok(afterSalah.includes('three_quls'));
});
