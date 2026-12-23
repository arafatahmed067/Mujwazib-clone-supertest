import test from 'node:test';
import assert from 'node:assert';
import { calculateQibla, computeNextPrayer, formatCountdown } from '../js/services/location.js';
import { JUZ_LIST, getJuz } from '../js/quran-reading/juz.js';
import { PRAYER_METHODS, TAFSIR_SOURCES, UMMAH_BASE } from '../js/services/ummah-api.js';
import { hijriFor } from '../js/services/hijri.js';
import { parseKnowledgeHash, knowledgeHash } from '../js/modules/knowledge.js';
import { surah } from '../js/quran/surahs.js';
import { VERSION } from '../js/config.js';

test('MUWAZIB version is updated to 0.28.0', () => {
  assert.equal(VERSION, '0.28.0');
});

test('Qibla great-circle bearing matches UmmahAPI within 0.5 degrees', () => {
  const dhaka = calculateQibla(23.8103, 90.4125);
  assert.ok(Math.abs(dhaka.qibla_direction - 277.57) < 0.5, `Dhaka bearing was ${dhaka.qibla_direction}`);
  assert.equal(dhaka.compass_bearing, 'W');
  assert.ok(Math.abs(dhaka.distance_km - 5172) < 25, `Dhaka distance was ${dhaka.distance_km}`);

  const london = calculateQibla(51.5074, -0.1278);
  assert.ok(london.qibla_direction > 118 && london.qibla_direction < 120);

  const nyc = calculateQibla(40.7128, -74.006);
  assert.ok(nyc.qibla_direction > 57 && nyc.qibla_direction < 60);
});

test('computeNextPrayer identifies upcoming prayer and formats countdown', () => {
  const mock = {
    prayer_times: { fajr: '05:14', sunrise: '06:35', dhuhr: '11:56', asr: '15:39', maghrib: '17:15', isha: '18:36' },
    prayer_datetimes: {
      fajr: '2026-12-19T05:14:00+06:00',
      sunrise: '2026-12-19T06:35:00+06:00',
      dhuhr: '2026-12-19T11:56:00+06:00',
      asr: '2026-12-19T15:39:00+06:00',
      maghrib: '2026-12-19T17:15:00+06:00',
      isha: '2026-12-19T18:36:00+06:00',
    },
  };
  const now = Date.parse('2026-12-19T11:26:00+06:00');
  const res = computeNextPrayer(mock, now);
  assert.equal(res.next.key, 'dhuhr');
  assert.equal(res.diffSec, 1800);
  assert.equal(formatCountdown(res.diffSec), '00:30:00');
});

test('30 Juz list has exact ordered boundaries matching Surah metadata', () => {
  assert.equal(JUZ_LIST.length, 30);
  for (let i = 0; i < 30; i++) {
    const j = JUZ_LIST[i];
    assert.equal(j.n, i + 1);
    const s = surah(j.surah);
    assert.ok(s, `Missing surah ${j.surah}`);
    assert.ok(j.ayah >= 1 && j.ayah <= s.ayahs, `Invalid ayah ${j.surah}:${j.ayah}`);
    assert.ok(j.page >= 1 && j.page <= 604, `Invalid page ${j.page}`);
    if (i > 0) assert.ok(j.page > JUZ_LIST[i - 1].page);
  }
  assert.equal(getJuz(30).surah, 78);
});

test('UmmahAPI constants use verified HTTPS base and authentic Tafsir sources', () => {
  assert.equal(UMMAH_BASE, 'https://ummahapi.com/api');
  assert.ok(PRAYER_METHODS.some((m) => m.key === 'Karachi'));
  assert.ok(PRAYER_METHODS.some((m) => m.key === 'MuslimWorldLeague'));
  assert.deepStrictEqual(
    TAFSIR_SOURCES.map((t) => t.key),
    ['ibn_kathir', 'maarif', 'muyassar', 'ibn_kathir_ar']
  );
});

test('Hijri adjustment shifts calculated day predictably', () => {
  const base = hijriFor('2026-12-19', 0);
  const minus1 = hijriFor('2026-12-19', -1);
  const plus1 = hijriFor('2026-12-19', 1);
  assert.ok(base.day >= 1 && base.day <= 30);
  assert.notEqual(base.day, minus1.day);
  assert.notEqual(base.day, plus1.day);
});

test('Knowledge hash parser supports new library & duas routes safely', () => {
  assert.deepStrictEqual(parseKnowledgeHash('#knowledge/library'), { page: 'library' });
  assert.deepStrictEqual(parseKnowledgeHash('#knowledge/duas'), { page: 'duas' });
  assert.equal(knowledgeHash({ page: 'library' }), '#knowledge/library');
  assert.equal(knowledgeHash({ page: 'duas' }), '#knowledge/duas');
  // Legacy routes intact
  assert.deepStrictEqual(parseKnowledgeHash('#knowledge/hadith/hdt-4560'), { page: 'hadith', id: 'hdt-4560' });
  assert.deepStrictEqual(parseKnowledgeHash('#knowledge/read'), { page: 'read' });
});

import { getBanglaTransliteration, formatArabicWithWaqf, detectWaqfNote, WAQF_GUIDE } from '../js/quran-reading/bn-translit.js';
import { TAFSIR_OPTIONS } from '../js/quran-reading/tafsir.js';

test('Bangla transliteration returns Bengali script for Al-Fatihah and fallback Arabic', () => {
  const f = getBanglaTransliteration(1, 1);
  assert.strictEqual(f.curated, true);
  assert.ok(/[\u0980-\u09FF]/.test(f.text), 'Curated pronunciation must contain Bengali script');
  const fb = getBanglaTransliteration(2, 2, 'ذَٰلِكَ الْكِتَابُ');
  assert.ok(/[\u0980-\u09FF]/.test(fb.text), 'Fallback pronunciation must contain Bengali script');
});

test('Waqf highlighter marks connecting and stopping signs safely', () => {
  assert.ok(WAQF_GUIDE.length >= 6);
  const html = formatArabicWithWaqf('لَا رَيْبَ ۛ فِيهِ ۛ هُدًى ۖ وَمَا ۙ', true, true);
  assert.ok(html.includes('wq-muanaqa'));
  assert.ok(html.includes('wq-wasl'));
  assert.ok(html.includes('wq-la'));
  assert.strictEqual(detectWaqfNote('وَمَا ۙ')?.cls, 'wq-la');
});

test('Tafsir options expose Bangla and English ONLY (no Arabic Tafsir)', () => {
  const langs = new Set(TAFSIR_OPTIONS.map((o) => o.lang));
  assert.deepStrictEqual([...langs].sort(), ['bn', 'en']);
  assert.ok(TAFSIR_OPTIONS.filter((o) => o.lang === 'bn').length >= 3);
  assert.ok(TAFSIR_OPTIONS.filter((o) => o.lang === 'en').length >= 2);
});
