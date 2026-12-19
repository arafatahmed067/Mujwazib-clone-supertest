import test from 'node:test';
import assert from 'node:assert';
import { readFileSync as read } from 'node:fs';
import { validDeed, checkDatasets, validHadith } from '../js/services/knowledge.js';
const load = (f) => JSON.parse(read(new URL('../data/' + f, import.meta.url), 'utf8'));
const deeds = load('beneficial-deeds.json');
const hadith = load('hadith.json');
const names = load('99-names-of-allah.json');
const byId = new Map(hadith.entries.map((h) => [h.id, h]));

test('every deed is valid and tied to a real Hadith by id', () => {
  const ids = new Set(hadith.entries.map((h) => h.id));
  assert.strictEqual(deeds.entries.length, 22);
  for (const d of deeds.entries) {
    assert.ok(validDeed(d, ids), d.id);
    assert.ok(byId.has(d.hadithId), `${d.id} -> ${d.hadithId}`);
    assert.ok(validHadith(byId.get(d.hadithId)), `${d.id}: supporting hadith must be a valid Authentic entry`);
  }
  assert.deepStrictEqual(checkDatasets({ hadith, deeds, names }), []);
});
test('deed ids and titles are unique', () => {
  assert.strictEqual(new Set(deeds.entries.map((d) => d.id)).size, 22);
  assert.strictEqual(new Set(deeds.entries.map((d) => d.title)).size, 22);
});
test('every explanation is complete English and Bangla prose of a useful length', () => {
  for (const d of deeds.entries) {
    for (const [k, min] of [['explanation', 200], ['explanationBn', 150]]) {
      const x = d[k];
      assert.ok(x.length >= min && x.length <= (k === 'explanation' ? 800 : 1000), `${d.id}.${k} length ${x.length}`);
      assert.ok(/[.।”)]$/.test(x.trim()), `${d.id}.${k} must end as a sentence`);
      assert.ok(!/\s{2,}|\.\.|TODO|lorem/i.test(x), `${d.id}.${k}`);
    }
    assert.ok(/[\u0980-\u09FF]/.test(d.explanationBn), `${d.id} Bangla`);
    assert.ok(!/[\u0980-\u09FF]/.test(d.explanation), `${d.id} English holds no Bangla`);
    assert.ok(/practice|means/.test(d.explanation), `${d.id} explains the practical meaning`);
    assert.ok(/বাস্তবে|অর্থ/.test(d.explanationBn), `${d.id} Bangla practical meaning`);
    assert.ok(!/\bGod\b/.test(d.explanation + d.title), d.id);
  }
});
test('explanations make no promise the Hadith itself does not make', () => {
  const risky = /(guarantee|will be forgiven|all your sins|certainly enter|surely|reward of \d|\d+ (times|rakah|rak'ah)|seventy|thousand)/i;
  for (const d of deeds.entries) assert.ok(!risky.test(d.explanation), `${d.id}: ${d.explanation.match(risky)?.[0]}`);
});
test('explanation and Hadith agree: key facts are in the Hadith text', () => {
  /* Each deed's explanation names concrete things; every one must appear in its own supporting Hadith. */
  const must = {
    'deed-five-prayers': ['Friday', 'Ramadan', 'major sins'],
    'deed-greet-first': ['three nights', 'greeting'],
    'deed-return-greeting': ['returning the greeting', 'visiting the sick', 'funeral', 'invitations', 'sneezes'],
    'deed-visit-sick': ['visiting the sick'],
    'deed-lenient-trade': ['lenient', 'sells', 'buys', 'debt'],
    'deed-control-anger': ['Do not get angry'],
    'deed-gentleness': ['deprived of gentleness'],
    'deed-excellence': ['sharpen', 'blade'],
    'deed-good-is-charity': ['charity'],
    'deed-cheerful-face': ['cheerful face'],
    'deed-kinship': ['Paradise'],
    'deed-mercy': ['mercy'],
    'deed-modesty': ['Modesty is part of faith'],
    'deed-speak-good': ['neighbor', 'guest'],
    'deed-avoid-backbiting': ['backbiting', 'slandered'],
    'deed-doubtful': ['doubtful', 'shepherd'],
    'deed-sincere-heart': ['hearts and deeds'],
    'deed-repent': ['camel'],
    'deed-stranger': ['stranger', 'evening'],
    'deed-guard-tongue': ['tongue', 'house', 'sin'],
    'deed-intention': ['intention', 'migration'],
    'deed-say-love': ['loves his brother']
  };
  for (const d of deeds.entries) {
    const text = byId.get(d.hadithId).en;
    for (const w of must[d.id] ?? []) assert.ok(text.toLowerCase().includes(w.toLowerCase()), `${d.id}: "${w}" not in hadith ${d.hadithId}`);
  }
  assert.deepStrictEqual(Object.keys(must).sort(), deeds.entries.map((d) => d.id).sort());
});
test('metadata states the real number of deeds and the editorial nature of the text', () => {
  assert.match(deeds.dataset.status, /^22 deeds/);
  assert.match(deeds.dataset.version, /^0\.14\.0/);
  assert.match(deeds.dataset.method, /not (official )?translations/i);
  for (const d of deeds.entries) assert.match(d.explanationStatus, /editorial/i);
});
