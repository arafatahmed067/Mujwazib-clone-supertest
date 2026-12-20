import test from'node:test';import assert from'node:assert';import{readFileSync}from'node:fs';import{createHash}from'node:crypto';
import{buildDhikr}from'../scripts/build-dhikr.mjs';
import*as D from'../js/services/dhikr.js';
import{validKnowledge,upgradeKnowledge,emptyKnowledge,toggleFavorite}from'../js/services/knowledge.js';
import{createBackup,parseBackup}from'../js/services/backup.js';
import{iso}from'../js/services/tracker.js';
import en from'../js/i18n/en.js';import bn from'../js/i18n/bn.js';

const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const source=JSON.parse(read('../data/source/deenone_all_duas.json'));
const built=JSON.parse(read('../data/deenone-duas.json'));
const ds=D.prepare(built);
const DAY='2026-12-17';

/* ---------- import ---------- */
test('every source record is imported: count read from the file, nothing dropped',()=>{
 assert.strictEqual(source.duas.length,source.total_duas);
 assert.strictEqual(built.entries.length,source.duas.length);
 assert.strictEqual(ds.total,source.duas.length);assert.strictEqual(ds.problems.length,0);
 assert.strictEqual(built.categories.length,source.categories.length)});
test('original global IDs, category IDs and names are preserved and unique',()=>{
 assert.deepStrictEqual(built.entries.map(e=>e.gid),source.duas.map(d=>d.global_id));
 assert.strictEqual(new Set(built.entries.map(e=>e.gid)).size,built.entries.length);
 assert.deepStrictEqual(built.categories.map(c=>[c.id,c.name,c.nameEn]),source.categories.map(c=>[c.id,c.name,c.name_en]));
 for(const[i,e]of built.entries.entries()){const s=source.duas[i];assert.deepStrictEqual(e.cats,s.category_ids);assert.strictEqual(e.cat,s.category_id)}});
test('text is copied unchanged: Arabic, Bangla, transliteration, English, reference, tags, chapter, name',()=>{
 for(const[i,e]of built.entries.entries()){const s=source.duas[i];
  assert.strictEqual(e.ar,s.arabic.replace(/\ufeff/g,''),'arabic '+e.gid);assert.strictEqual(e.bn,s.translation);assert.strictEqual(e.tr,s.transliteration);
  assert.strictEqual(e.en,s.english);assert.strictEqual(e.ref,s.reference);assert.strictEqual(e.tags,s.tags);assert.strictEqual(e.chapter,s.chapter);assert.strictEqual(e.name,s.name)}});
test('the only text edit is removing an invisible byte order mark, from exactly 6 Arabic fields',()=>{
 const had=source.duas.filter(d=>d.arabic.includes('\ufeff')).map(d=>d.global_id);assert.strictEqual(had.length,6);
 assert.ok(built.entries.every(e=>!e.ar.includes('\ufeff')))});
test('incomplete records are kept and flagged, not dropped (counts match the report)',()=>{
 const r=JSON.parse(read('../data/deenone-import-report.json'));
 const n=f=>built.entries.filter(e=>!e[f]).length;
 assert.strictEqual(n('ar'),12);assert.strictEqual(n('bn'),18);assert.strictEqual(n('tr'),33);assert.strictEqual(n('en'),0);assert.strictEqual(n('ref'),67);
 assert.strictEqual(r.missingFields.arabic.length,12);assert.strictEqual(r.counts.imported,421);
 assert.ok(built.entries.find(e=>e.gid===72).flags.includes('no-arabic'))});
test('nothing is invented: no repetition field exists, and empty fields stay empty',()=>{
 assert.ok(built.entries.every(e=>!('rep'in e)));assert.strictEqual(built.entries.find(e=>e.gid===72).ar,'')});
test('chapter: the source value is kept; blank ones follow the record before them in the same category',()=>{
 assert.strictEqual(built.entries.filter(e=>!e.chapter).length,202);assert.ok(built.entries.every(e=>e.grp));
 assert.strictEqual(built.entries.filter(e=>e.inh).length,202);
 assert.strictEqual(built.entries.find(e=>e.gid===97).grp.replace(/\u200c/g,''),built.entries.find(e=>e.gid===96).chapter.replace(/\u200c/g,''))});
test('builder is deterministic and reports duplicate IDs instead of hiding them',()=>{
 const again=buildDhikr(source,{date:'x'}).data.entries;assert.deepStrictEqual(again.map(e=>e.id),built.entries.map(e=>e.id));
 const dup=structuredClone(source);dup.duas.push({...dup.duas[0]});
 const{report}=buildDhikr(dup);assert.deepStrictEqual(report.problems.duplicateGlobalIds,[1]);assert.strictEqual(report.counts.imported,422)});
test('source file is byte-for-byte the downloaded one (hash recorded in the dataset)',()=>{
 assert.strictEqual(createHash('sha256').update(readFileSync(new URL('../data/source/deenone_all_duas.json',import.meta.url))).digest('hex'),built.dataset.sourceSha256)});
test('category counts: every dua is reachable through every category it belongs to',()=>{
 for(const c of ds.categories){assert.strictEqual(ds.byCat.get(c.id).length,c.n);assert.strictEqual(c.n,source.categories.find(x=>x.id===c.id).dua_count)}
 assert.strictEqual(ds.categories.reduce((a,c)=>a+c.n,0),537)});

/* ---------- routes, occasions, search ---------- */
test('dhikr routes parse safely',()=>{
 assert.deepStrictEqual(D.parseDhikrId(undefined),{view:'home'});assert.deepStrictEqual(D.parseDhikrId('all'),{view:'all'});
 assert.deepStrictEqual(D.parseDhikrId('c-8'),{view:'cat',cat:8});assert.deepStrictEqual(D.parseDhikrId('o-sleep'),{view:'occasion',key:'sleep'});
 assert.deepStrictEqual(D.parseDhikrId('dk-12'),{view:'entry',id:'dk-12'});
 for(const bad of['x','dk-','dk-abc','o-nothing','c-','../x','dk-123456'])assert.strictEqual(D.parseDhikrId(bad).view,'home')});
test('daily occasions are real source chapters, with the real counts',()=>{
 assert.strictEqual(D.occasionEntries(ds,'morning-evening').length,28);assert.strictEqual(D.occasionEntries(ds,'waking').length,4);
 assert.strictEqual(D.occasionEntries(ds,'sleep').length,19);assert.strictEqual(D.occasionEntries(ds,'after-salah').length,31);
 assert.ok(D.occasionEntries(ds,'sleep').every(e=>e.cat===1))});
test('search finds Arabic without typing the vowel marks',()=>{
 const a=ds.byId.get('dk-2').ar,plain=a.replace(/[\u064B-\u065F\u0670]/g,'').split(' ').slice(0,3).join(' ');
 assert.ok(D.list(ds,{q:plain},{},DAY).some(e=>e.id==='dk-2'));
 assert.ok(D.list(ds,{q:a.split(' ').slice(0,3).join(' ')},{},DAY).some(e=>e.id==='dk-2'))});
test('search works in Bangla (also without the invisible joiner), in English, by tag, by reference and by ID',()=>{
 assert.strictEqual(D.list(ds,{q:'যিকর'},{},DAY).length,D.list(ds,{q:'যিক্‌র'},{},DAY).length);assert.ok(D.list(ds,{q:'যিকর'},{},DAY).length>100);
 assert.ok(D.list(ds,{q:'resurrection'},{},DAY).some(e=>e.id==='dk-2'));assert.ok(D.list(ds,{q:'ঘুম উঠা'},{},DAY).some(e=>e.id==='dk-2'));
 assert.ok(D.list(ds,{q:'৬৩১৪'},{},DAY).some(e=>e.id==='dk-2'));assert.ok(D.list(ds,{q:'6314'},{},DAY).some(e=>e.id==='dk-2'));
 assert.ok(D.list(ds,{q:'dk-2'},{},DAY).some(e=>e.id==='dk-2'));assert.deepStrictEqual(D.list(ds,{q:'zzzzqqq'},{},DAY),[])});
test('listing: all entries once each; category filter; sorts; status filters',()=>{
 const all=D.list(ds,{},{},DAY);assert.strictEqual(all.length,421);assert.strictEqual(new Set(all.map(e=>e.id)).size,421);
 assert.deepStrictEqual(all.map(e=>e.gid),[...all.map(e=>e.gid)].sort((a,b)=>a-b));
 assert.strictEqual(D.list(ds,{cat:17},{},DAY).length,77);assert.strictEqual(D.list(ds,{cat:8,sort:'chapter'},{},DAY).length,102);
 const byCat=D.list(ds,{sort:'category'},{},DAY);assert.strictEqual(byCat.length,421);assert.strictEqual(byCat[0].cat,ds.categories[0].id);
 const k={dhikrLog:{[DAY]:['dk-2','dk-3']},dhikrFav:['dk-5']};
 assert.strictEqual(D.list(ds,{status:'done'},k,DAY).length,2);assert.strictEqual(D.list(ds,{status:'todo'},k,DAY).length,419);
 assert.deepStrictEqual(D.list(ds,{status:'fav'},k,DAY).map(e=>e.id),['dk-5']);assert.strictEqual(D.list(ds,{status:'done'},k,'2026-12-18').length,0)});
test('chapter listing inside a category is in source order with no repeats',()=>{const g=D.groupsOf(ds,8);assert.strictEqual(new Set(g).size,g.length);assert.ok(g.length>5)});

/* ---------- completion, days, favourites ---------- */
test('completion: toggles one entry for one day, never duplicates, never touches other days',()=>{
 const k={};assert.strictEqual(D.toggleDone(k,'dk-1','2026-12-16'),true);assert.strictEqual(D.toggleDone(k,'dk-1',DAY),true);
 assert.strictEqual(D.isDone(k,'dk-1',DAY),true);assert.strictEqual(D.toggleDone(k,'dk-1',DAY),false);
 assert.strictEqual(D.isDone(k,'dk-1',DAY),false);assert.strictEqual(D.isDone(k,'dk-1','2026-12-16'),true);assert.strictEqual(k.dhikrLog[DAY],undefined)});
test('a Dhikr done yesterday is not done today; history and lifetime stay',()=>{
 const k={dhikrLog:{'2026-12-16':['dk-1','dk-2'],'2026-12-10':['dk-1']}};
 assert.strictEqual(D.isDone(k,'dk-1',DAY),false);assert.deepStrictEqual(D.history(k,'dk-1'),{days:2,last:'2026-12-16'});
 assert.deepStrictEqual(D.totals(k,DAY),{today:0,all:3,activeDays:2});assert.deepStrictEqual(D.progressOf([{id:'dk-1'},{id:'dk-2'},{id:'dk-9'}],k,'2026-12-16'),{done:2,total:3,pct:67})});
test('local day: a late-evening time in a far-east zone is still that local day (no UTC shift)',()=>{
 const old=process.env.TZ;process.env.TZ='Pacific/Kiritimati';
 try{const d=new Date(2026,11,18,0,30);assert.strictEqual(iso(d),'2026-12-18');assert.notStrictEqual(d.toISOString().slice(0,10),'2026-12-18')}finally{process.env.TZ=old}
 process.env.TZ='Pacific/Pago_Pago';try{const d=new Date(2026,11,17,23,30);assert.strictEqual(iso(d),'2026-12-17')}finally{process.env.TZ=old}});
test('favourites toggle and prefs are bounded',()=>{
 const k={};assert.strictEqual(D.toggleFav(k,'dk-4'),true);assert.ok(D.isFav(k,'dk-4'));assert.strictEqual(D.toggleFav(k,'dk-4'),false);
 D.setPref(k,'arSize',99);assert.strictEqual(D.prefs(k).arSize,5);D.setPref(k,'arSize',-3);assert.strictEqual(D.prefs(k).arSize,1);D.setPref(k,'en','junk');assert.strictEqual(D.prefs(k).en,'auto');
 assert.strictEqual(D.showEnglish({},'en'),true);assert.strictEqual(D.showEnglish({},'bn'),false);D.setPref(k,'en','on');assert.strictEqual(D.showEnglish(k,'bn'),true)});
test('english text is offered only when it really is English',()=>{
 assert.strictEqual(D.hasEnglish(ds.byId.get('dk-2')),true);assert.strictEqual(D.hasEnglish(ds.byId.get('dk-72')),false);
 assert.deepStrictEqual(D.gaps(ds.byId.get('dk-72')),['ar','tr','bn'])});

/* ---------- storage record, backup, compatibility ---------- */
test('old records without Dhikr fields are still valid and unchanged by the upgrade',()=>{
 const old=emptyKnowledge();assert.strictEqual(validKnowledge(old),true);const up=upgradeKnowledge(old);assert.deepStrictEqual(up,old);
 const v1={v:1,favorites:{hadith:['a'],deeds:[],names:[]},deedsDone:{}};assert.strictEqual(validKnowledge(v1),true)});
test('a record with Dhikr data is valid; malformed Dhikr data is rejected; duplicates are cleaned, not fatal',()=>{
 const k=emptyKnowledge();k.dhikrLog={[DAY]:['dk-1','dk-2']};k.dhikrFav=['dk-3'];k.dhikrPrefs={arSize:3,en:'on'};assert.strictEqual(validKnowledge(k),true);
 const bad=(f)=>{const x=structuredClone(k);f(x);assert.strictEqual(validKnowledge(x),false)};
 bad(x=>x.dhikrLog={'2026-13-40':['dk-1']});bad(x=>x.dhikrLog={[DAY]:['evil']});bad(x=>x.dhikrLog={[DAY]:'dk-1'});bad(x=>x.dhikrFav=['<script>']);bad(x=>x.dhikrFav={});
 bad(x=>x.dhikrPrefs={arSize:9});bad(x=>x.dhikrPrefs={en:'x'});bad(x=>x.dhikrLog=[]);
 const dup=structuredClone(k);dup.dhikrLog[DAY]=['dk-1','dk-1','dk-2'];dup.dhikrFav=['dk-3','dk-3'];assert.strictEqual(validKnowledge(dup),true);
 const up=upgradeKnowledge(dup);assert.deepStrictEqual(up.dhikrLog[DAY],['dk-1','dk-2']);assert.deepStrictEqual(up.dhikrFav,['dk-3'])});
test('existing knowledge data (favourites, deeds, hadith) is untouched by Dhikr changes',()=>{
 const k=emptyKnowledge();toggleFavorite(k,'hadith','hdt-1');k.deedsDone.x=DAY;k.hadithRead.h=DAY;k.hadithCounted.h=DAY;
 const before=structuredClone(k);D.toggleDone(k,'dk-1',DAY);D.toggleFav(k,'dk-1');D.setPref(k,'arSize',4);
 for(const f of['favorites','deedsDone','hadithRead','hadithCounted'])assert.deepStrictEqual(k[f],before[f])});
test('backup: Dhikr data is exported, validated on restore and round-trips',()=>{
 const k=emptyKnowledge();k.dhikrLog={[DAY]:['dk-1'],'2026-12-01':['dk-2','dk-3']};k.dhikrFav=['dk-9'];k.dhikrPrefs={arSize:4,en:'off'};
 const s={theme:'emerald',language:'bn',palette:'green'};const b=createBackup(s,[],undefined,k);assert.strictEqual(b.backupVersion,4);
 const back=parseBackup(JSON.stringify(b));assert.deepStrictEqual(back.knowledge.dhikrLog,k.dhikrLog);assert.deepStrictEqual(back.knowledge.dhikrFav,['dk-9']);assert.deepStrictEqual(back.knowledge.dhikrPrefs,k.dhikrPrefs);
 const evil=structuredClone(b);evil.knowledge.dhikrLog={[DAY]:['<img onerror=1>']};assert.throws(()=>parseBackup(JSON.stringify(evil)),/badData/);
 const old={...b};delete old.knowledge;assert.doesNotThrow(()=>parseBackup(JSON.stringify(old)))});

/* ---------- text and wiring ---------- */
test('English and Bangla carry the same Dhikr strings, and nothing is empty',()=>{
 const ks=Object.keys(en).filter(k=>k.startsWith('dk_'));assert.ok(ks.length>40);
 for(const k of ks){assert.ok(bn[k],'bn missing '+k);assert.ok(en[k])}
 assert.deepStrictEqual(Object.keys(en).sort(),Object.keys(bn).sort())});
test('new files are in the service worker precache and the version is 0.21.2',()=>{
 const sw=read('../service-worker.js');for(const f of['js/modules/dhikr-library.js','js/services/dhikr.js','data/dhikr.json','data/deenone-duas.json','assets/fonts/arabic-400.woff2'])assert.ok(sw.includes(`'${f}'`),f);
 assert.ok(sw.includes('muwazib-shell-0.21.2'));assert.ok(read('../js/config.js').includes("VERSION='0.21.2'"))});
test('the module makes no network request to the dataset source at run time',()=>{
 for(const f of['../js/modules/dhikr-library.js','../js/services/dhikr.js'])assert.ok(!/githubusercontent|raw\.github|api\.github/.test(read(f)),f);
 assert.ok(read('../js/services/dhikr.js').includes("data/dhikr.json"))});
test('Tasbih hand-off: no second counting engine, target only when the data gives one',()=>{
 const ui=read('../js/modules/dhikr-library.js');assert.ok(ui.includes('tasbihStart'));assert.ok(!/T\.add|services\/tasbih/.test(ui));
 assert.ok(ui.includes('Number.isInteger(e.rep)&&e.rep>0?e.rep:0'))});
