import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  lastHadithReadDay,
  evaluateDay,
  evaluateWeek,
  evaluateSummary,
  weekStartFor,
  weekDays,
} from '../js/services/akhirah.js';

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');

test('0.23.1 Fix 1: phase labels aligned across ROADMAP, PRODUCT_SPECIFICATION, and FEATURES', () => {
  const roadmap = read('../ROADMAP.md');
  const spec = read('../PRODUCT_SPECIFICATION.md');
  const features = read('../FEATURES.md');
  assert.ok(roadmap.includes('Phase 3 — Quran (Listen, Read, Memorize)'));
  assert.ok(roadmap.includes('Phase 5 — Engagement'));
  assert.ok(roadmap.includes('Phase 8 — UI/UX'));
  assert.ok(spec.includes('Phase 3 — Quran (Listen, Read, Memorize)'));
  assert.ok(spec.includes('Phase 5 — Engagement'));
  assert.ok(features.includes('0.23.1 — Small Fixes'));
});

test('0.23.1 Fix 2: date-stable Hadith cutoff — before/on cutoff keeps Hadith, after cutoff excludes, not-all-read never excludes, explicit flag overrides', () => {
  const hadithIds = ['h1', 'h2'];
  const partialKnowledge = { hadithCounted: { h1: '2026-06-01' }, hadithRead: { h1: '2026-06-01' } };
  assert.equal(lastHadithReadDay(partialKnowledge, hadithIds), null);

  const fullKnowledge = {
    hadithCounted: { h1: '2026-06-01', h2: '2026-06-05' },
    hadithRead: { h1: '2026-06-01', h2: '2026-06-05' },
  };
  assert.equal(lastHadithReadDay(fullKnowledge, hadithIds), '2026-06-05');

  const cfg = {
    v: 1,
    startedOn: '2026-06-01',
    dhikrId: 'subhan',
    weeklyTarget: 5,
    targets: { ayahs: 1, hadith: 1, dhikr: 10 },
  };
  const baseDeps = {
    hifz: { v: 1, items: {}, counted: {} },
    knowledge: fullKnowledge,
    tasbih: { active: {}, history: [] },
    hadithIds,
  };

  const onCutoff = evaluateDay(cfg, baseDeps, '2026-06-05');
  assert.equal(onCutoff.parts.hadith.nothingLeft, false);
  assert.equal(onCutoff.includedParts, 3);

  const beforeCutoff = evaluateDay(cfg, baseDeps, '2026-06-03');
  assert.equal(beforeCutoff.parts.hadith.nothingLeft, false);
  assert.equal(beforeCutoff.includedParts, 3);

  const afterCutoff = evaluateDay(cfg, baseDeps, '2026-06-06');
  assert.equal(afterCutoff.parts.hadith.nothingLeft, true);
  assert.equal(afterCutoff.parts.hadith.included, false);
  assert.equal(afterCutoff.includedParts, 2);

  const explicitOverride = evaluateDay(cfg, { ...baseDeps, allHadithRead: true }, '2026-06-03');
  assert.equal(explicitOverride.parts.hadith.nothingLeft, true);
  assert.equal(explicitOverride.includedParts, 2);
});

test('0.23.1 Fix 3: starting week status is starting when incomplete and counts only when successful', () => {
  // 2026-06-08 is Monday; Saturday-Friday week containing it is 2026-06-06 .. 2026-06-12
  assert.equal(weekStartFor('2026-06-08'), '2026-06-06');
  assert.equal(weekDays('2026-06-06')[6], '2026-06-12');

  const cfg = {
    v: 1,
    startedOn: '2026-06-08',
    dhikrId: 'subhan',
    weeklyTarget: 3,
    targets: { ayahs: 1, hadith: 1, dhikr: 10 },
  };
  const emptyDeps = {
    hifz: { v: 1, items: {}, counted: {} },
    knowledge: { hadithCounted: {}, hadithRead: {} },
    tasbih: { active: {}, history: [] },
    hadithIds: ['h1', 'h2'],
  };

  // After the starting week has ended, with 0 completed days -> status 'starting', skipped in runs
  const startWk = evaluateWeek(cfg, emptyDeps, '2026-06-06', '2026-06-20');
  assert.equal(startWk.isStartingWeek, true);
  assert.equal(startWk.status, 'starting');
  assert.equal(startWk.successful, false);

  const summaryIncomplete = evaluateSummary(cfg, emptyDeps, '2026-06-20');
  assert.equal(summaryIncomplete.totalSuccessfulWeeks, 0);
  assert.equal(summaryIncomplete.bestRun, 0);
  assert.equal(summaryIncomplete.currentRun, 0);

  // When the user actually meets weeklyTarget during the starting week -> status 'successful', counted normally
  const hifzDone = {
    v: 1,
    items: {},
    counted: { '1:1': '2026-06-08', '1:2': '2026-06-09', '1:3': '2026-06-10' },
  };
  const knowledgeDone = {
    hadithCounted: { h1: '2026-06-08', h2: '2026-06-09', h3: '2026-06-10' },
    hadithRead: {},
  };
  const tasbihDone = {
    active: {
      subhan: { events: [['2026-06-08', 10], ['2026-06-09', 10], ['2026-06-10', 10]] },
    },
    history: [],
  };
  const doneDeps = { hifz: hifzDone, knowledge: knowledgeDone, tasbih: tasbihDone, hadithIds: ['h1', 'h2', 'h3', 'h4'] };
  const startWkDone = evaluateWeek(cfg, doneDeps, '2026-06-06', '2026-06-20');
  assert.equal(startWkDone.isStartingWeek, true);
  assert.equal(startWkDone.status, 'successful');
  assert.equal(startWkDone.successful, true);

  const summaryDone = evaluateSummary(cfg, doneDeps, '2026-06-20');
  assert.equal(summaryDone.totalSuccessfulWeeks, 1);
  assert.equal(summaryDone.bestRun, 1);
});

test('0.23.1 Fix 4: DATA_MODEL.md documents tasbihSelect target behavior', () => {
  const dm = read('../DATA_MODEL.md');
  assert.ok(dm.includes('tasbihSelect'));
  assert.ok(dm.includes('no target set yet'));
});
