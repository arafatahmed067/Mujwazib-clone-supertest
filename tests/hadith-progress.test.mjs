import test from'node:test';import assert from'node:assert';import{readFileSync}from'node:fs';
import{progress,streaks,recent,nextUnread,dailyCount,DAILY_GOAL}from'../js/services/hadith-progress.js';
import{setHadithRead,isHadithRead,validKnowledge,upgradeKnowledge,emptyKnowledge,validHadith}from'../js/services/knowledge.js';
import{addDays}from'../js/services/tracker.js';
const load=f=>JSON.parse(readFileSync(new URL(`../data/${f}`,import.meta.url),'utf8'));
/* Builds a record where each listed day has `n` Hadith counted (ids h0,h1,...). */
const counted=(spec)=>{const c={};let i=0;for(const[d,n]of Object.entries(spec))for(let j=0;j<n;j++)c[`h${i++}`]=d;return{...emptyKnowledge(),hadithCounted:c}};
const ids=n=>Array.from({length:n},(_,i)=>`h${i}`);

test('the daily goal is five unique Hadith',()=>{assert.strictEqual(DAILY_GOAL,5)});
test('reading one Hadith moves the counter; the same one read again does not add',()=>{
 const k=emptyKnowledge();assert.strictEqual(setHadithRead(k,'a','2026-12-15'),true);assert.strictEqual(dailyCount(k,'2026-12-15'),1);
 assert.strictEqual(setHadithRead(k,'a','2026-12-15'),false);assert.strictEqual(dailyCount(k,'2026-12-15'),1);
 assert.strictEqual(setHadithRead(k,'a','2026-12-15'),true);assert.strictEqual(dailyCount(k,'2026-12-15'),1)});
test('unmarking keeps the permanent count, so a completed day never shrinks',()=>{
 const k=emptyKnowledge();for(const h of['a','b','c','d','e'])setHadithRead(k,h,'2026-12-14');
 assert.strictEqual(dailyCount(k,'2026-12-14'),5);
 setHadithRead(k,'a','2026-12-15');assert.strictEqual(isHadithRead(k,'a'),false);
 assert.strictEqual(dailyCount(k,'2026-12-14'),5);assert.strictEqual(streaks(k,'2026-12-15').current,1)});
test('re-reading an old Hadith on a later day does not count again',()=>{
 const k=emptyKnowledge();setHadithRead(k,'a','2026-12-10');setHadithRead(k,'a','2026-12-11');setHadithRead(k,'a','2026-12-11');
 assert.strictEqual(dailyCount(k,'2026-12-10'),1);assert.strictEqual(dailyCount(k,'2026-12-11'),0)});
test('progress totals come from the collection given, not a hardcoded number',()=>{
 const k=counted({'2026-12-15':2});setHadithRead(k,'h0','2026-12-15');
 const p=progress(k,'2026-12-15',ids(10));assert.deepStrictEqual([p.total,p.read,p.unread,p.todayCount,p.left,p.percent],[10,1,9,2,3,10]);
 assert.strictEqual(progress(k,'2026-12-15',ids(436)).total,436)});
test('goal completes at five, and only then',()=>{
 assert.strictEqual(progress(counted({'2026-12-15':4}),'2026-12-15',ids(9)).doneToday,false);
 assert.strictEqual(progress(counted({'2026-12-15':5}),'2026-12-15',ids(9)).doneToday,true)});
test('a streak counts consecutive qualifying local days',()=>{
 const k=counted({'2026-12-13':5,'2026-12-14':5,'2026-12-15':5});assert.deepStrictEqual(streaks(k,'2026-12-15'),{current:3,longest:3})});
test('today not yet complete does not break the streak',()=>{
 const k=counted({'2026-12-13':5,'2026-12-14':5});assert.deepStrictEqual(streaks(k,'2026-12-15'),{current:2,longest:2})});
test('a missed qualifying day breaks the current streak but keeps the longest',()=>{
 const k=counted({'2026-12-08':5,'2026-12-09':5,'2026-12-10':5,'2026-12-12':5,'2026-12-13':5});
 assert.deepStrictEqual(streaks(k,'2026-12-13'),{current:2,longest:3})});
test('a partial day (under five) does not qualify and breaks the run',()=>{
 const k=counted({'2026-12-13':5,'2026-12-14':4,'2026-12-15':5});assert.deepStrictEqual(streaks(k,'2026-12-15'),{current:1,longest:1})});
test('month and year boundaries are continuous (calendar arithmetic, no millisecond drift)',()=>{
 assert.strictEqual(addDays('2026-12-31',1),'2027-01-01');assert.strictEqual(addDays('2028-02-28',1),'2028-02-29');assert.strictEqual(addDays('2027-03-01',-1),'2027-02-28');
 const k=counted({'2027-02-28':5,'2027-03-01':5});assert.deepStrictEqual(streaks(k,'2027-03-01'),{current:2,longest:2})});
test('days after today are ignored for the longest streak',()=>{
 const k=counted({'2026-12-14':5,'2026-12-15':5,'2026-12-20':5});assert.strictEqual(streaks(k,'2026-12-15').longest,2)});
test('the weekly view lists seven days, oldest first, with counts',()=>{
 const r=recent(counted({'2026-12-15':5,'2026-12-09':2}),'2026-12-15',7);
 assert.strictEqual(r.length,7);assert.strictEqual(r[0].day,'2026-12-09');assert.strictEqual(r[0].count,2);assert.strictEqual(r[6].count,5)});
test('next unread follows list order, wraps round, and is null when all are read',()=>{
 const k={...emptyKnowledge(),hadithRead:{h0:'x',h2:'x'}};k.hadithCounted={h0:'x',h2:'x'};
 assert.strictEqual(nextUnread(k,ids(4),null),'h1');assert.strictEqual(nextUnread(k,ids(4),'h1'),'h3');assert.strictEqual(nextUnread(k,ids(4),'h3'),'h1');
 const all={...emptyKnowledge(),hadithRead:{h0:'x',h1:'x'}};all.hadithCounted={...all.hadithRead};assert.strictEqual(nextUnread(all,ids(2),null),null)});
test('v1 records (0.11.0) are accepted and upgraded without losing favourites or completions',()=>{
 const v1={v:1,favorites:{hadith:['hdt-4560']},deedsDone:{'deed-intention':'2026-12-14'}};
 assert.ok(validKnowledge(v1));const up=upgradeKnowledge(v1);
 assert.strictEqual(up.v,2);assert.deepStrictEqual(up.favorites,v1.favorites);assert.deepStrictEqual(up.deedsDone,v1.deedsDone);assert.deepStrictEqual(up.hadithRead,{});
 assert.ok(validKnowledge(up))});
test('v2 must carry its Hadith fields, and read Hadith must be counted',()=>{
 assert.strictEqual(validKnowledge({v:2,favorites:{hadith:[]},deedsDone:{}}),false);
 assert.strictEqual(validKnowledge({v:2,favorites:{hadith:[]},deedsDone:{},hadithRead:{'x':'bad'},hadithCounted:{}}),false);
 const k={v:1,favorites:{hadith:[]},deedsDone:{},};const u=upgradeKnowledge({...k,hadithRead:{a:'2026-12-14'}});assert.strictEqual(u.hadithCounted.a,'2026-12-14')});
test('the bundled Hadith are all valid, unique and still Authentic',()=>{
 const h=load('hadith.json').entries;assert.strictEqual(h.length,436);assert.ok(h.every(validHadith));assert.strictEqual(new Set(h.map(x=>x.id)).size,436)});
test('every bundled deed links to a Hadith that exists',()=>{
 const hs=new Set(load('hadith.json').entries.map(x=>x.id));const d=load('beneficial-deeds.json').entries;
 assert.ok(d.length>=20,'expected the expanded deed set');assert.ok(d.every(x=>hs.has(x.hadithId)),'a deed points to a missing Hadith');
 assert.strictEqual(new Set(d.map(x=>x.id)).size,d.length)});

/* ---- 0.14.0: unread-only main list and the Read section ---- */
import { splitByRead } from '../js/services/hadith-progress.js';
{
  const test_ = test, assert_ = assert;
  const E = Array.from({ length: 436 }, (_, i) => ({ id: 'h' + i }));
  test_('0.14.0: all 436 start unread; each read moves one from the main list to Read', () => {
    const k = emptyKnowledge();
    let s = splitByRead(k, E);
    assert_.strictEqual(s.unread.length, 436); assert_.strictEqual(s.read.length, 0);
    setHadithRead(k, 'h10', '2026-12-01');
    s = splitByRead(k, E);
    assert_.strictEqual(s.unread.length, 435); assert_.strictEqual(s.read.length, 1);
    assert_.ok(!s.unread.some((h) => h.id === 'h10')); assert_.strictEqual(s.read[0].id, 'h10');
    for (let i = 0; i < 49; i++) setHadithRead(k, 'h' + (20 + i), '2026-12-02');
    s = splitByRead(k, E);
    assert_.strictEqual(s.unread.length, 386); assert_.strictEqual(s.read.length, 50);
    assert_.strictEqual(s.unread.length + s.read.length, 436);
  });
  test_('0.14.0: marking unread returns the Hadith to the main list in collection order; counted history is untouched', () => {
    const k = emptyKnowledge();
    setHadithRead(k, 'h5', '2026-12-01'); setHadithRead(k, 'h3', '2026-12-01');
    setHadithRead(k, 'h5', '2026-12-03'); /* toggle: now unread */
    const s = splitByRead(k, E);
    assert_.ok(s.unread.some((h) => h.id === 'h5'));
    assert_.deepStrictEqual(s.unread.slice(0, 7).map((h) => h.id), ['h0', 'h1', 'h2', 'h4', 'h5', 'h6', 'h7']);
    assert_.strictEqual(k.hadithCounted.h5, '2026-12-01', 'daily goal history is never reduced');
    assert_.deepStrictEqual(s.read.map((h) => h.id), ['h3']);
  });
  test_('0.14.0: Read lists the most recently read first', () => {
    const k = emptyKnowledge();
    setHadithRead(k, 'h9', '2026-12-01'); setHadithRead(k, 'h2', '2026-12-05'); setHadithRead(k, 'h7', '2026-12-05');
    assert_.deepStrictEqual(splitByRead(k, E).read.map((h) => h.id), ['h2', 'h7', 'h9']);
  });
  test_('0.14.0: progress counts, favourites and older saved data are unaffected by the new lists', () => {
    const old = { v: 1, favorites: { hadith: ['h1'], deeds: [], names: [] }, deedsDone: {} };
    assert_.ok(validKnowledge(old));
    const k = upgradeKnowledge(old);
    setHadithRead(k, 'h1', '2026-12-01');
    const s = splitByRead(k, E);
    assert_.strictEqual(s.read.length, 1);
    assert_.deepStrictEqual(k.favorites.hadith, ['h1'], 'favourite stays when read status changes');
    setHadithRead(k, 'h1', '2026-12-02');
    assert_.deepStrictEqual(k.favorites.hadith, ['h1']);
    assert_.strictEqual(progress(k, '2026-12-02', E.map((h) => h.id)).read, 0);
  });
}
