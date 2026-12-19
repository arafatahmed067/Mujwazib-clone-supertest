import test from'node:test';import assert from'node:assert';import{readFileSync}from'node:fs';
import{checkDatasets,validHadith,validName,normalizeName,validKnowledge,emptyKnowledge,toggleFavorite,toggleDeed,isFavorite,matches}from'../js/services/knowledge.js';
import{createHash}from'node:crypto';
import{createBackup,parseBackup}from'../js/services/backup.js';
const load=f=>JSON.parse(readFileSync(new URL(`../data/${f}`,import.meta.url),'utf8'));
const data=()=>({hadith:load('hadith.json'),deeds:load('beneficial-deeds.json'),dhikr:load('dhikr.json'),names:load('99-names-of-allah.json')});

test('bundled datasets pass every check',()=>{assert.deepStrictEqual(checkDatasets(data()),[])});
test('the whole bundled hadith collection is loaded: all Authentic, all with source fields, none dropped',()=>{
  const h=load('hadith.json').entries;assert.strictEqual(h.length,436);assert.strictEqual(new Set(h.map(x=>x.id)).size,436);
 for(const x of h){assert.strictEqual(x.grade,'Authentic');assert.ok(x.ar&&x.en&&x.bn&&(x.reference||x.attribution)&&x.sourceUrl.startsWith('https://hadeethenc.com/'));assert.ok(validHadith(x))}});
test('hadith text is the HadeethEnc wording, not edited here',()=>{
 const h=load('hadith.json').entries.find(x=>x.id==='hdt-5365');assert.ok(h.en.includes('It is unlawful for a Muslim to desert his fellow Muslim for more than three nights'));assert.strictEqual(h.reference,'Sahih al-Bukhari 6077')});
test('a hadith is never accepted unless its grade is exactly Authentic',()=>{
 const base=load('hadith.json').entries[0];
 for(const g of['Sahih','Hasan','Da\'if',undefined,'']) assert.strictEqual(validHadith({...base,grade:g}),false,`grade ${g} must be rejected`);
 assert.strictEqual(validHadith(base),true)});
test('the supplied 99 Names file is byte-for-byte unchanged',()=>{
 const hash=createHash('sha256').update(readFileSync(new URL('../data/99-names-of-allah.json',import.meta.url))).digest('hex');
 assert.strictEqual(hash,'9c08f20f52d44d28c8aa8f624a7c18b6a40e5dbf1733744732caf165368c7917')});
test('names: exactly 99 entries, numbers 1 to 99, each unique and complete',()=>{
 const n=load('99-names-of-allah.json').names;assert.strictEqual(n.length,99);
 assert.deepStrictEqual(n.map(x=>x.number),Array.from({length:99},(_,i)=>i+1));
 for(const x of n){assert.ok(validName(x),String(x.number));assert.ok(x.arabic&&x.pronunciation.english&&x.pronunciation.bangla&&x.meaning.english&&x.meaning.bangla)}});
test('names: first and last entries match the supplied text exactly',()=>{
 const e=load('99-names-of-allah.json').names;assert.strictEqual(e[0].arabic,'الرَّحْمَٰنُ');assert.strictEqual(e[0].pronunciation.english,'Ar-Rahman');
 assert.strictEqual(e[98].pronunciation.english,'As-Sabur');assert.strictEqual(e[98].meaning.english,'The Most Patient')});
test('names: normalised for display, id kept as name-NN so older favourites still match',()=>{
 assert.deepStrictEqual(normalizeName(load('99-names-of-allah.json').names[0]),{id:'name-01',no:1,arabic:'الرَّحْمَٰنُ',en:'Ar-Rahman',bn:'আর-রহমান',meaningEn:'The Most Gracious',meaningBn:'পরম করুণাময়'})});
test('MUWAZIB-written text never says God where Allah is required (HadeethEnc wording is kept verbatim, not checked)',()=>{
  const d=data();const all=JSON.stringify({deeds:d.deeds,names:d.names});assert.ok(!/\bGod\b/.test(all),'found God in MUWAZIB text');
 const bad=structuredClone(d);bad.names.names[0].meaning.english='God, the Most Gracious';assert.ok(checkDatasets(bad).some(p=>/God/.test(p)))});
test('checker rejects a wrong name count and an unsourced deed',()=>{
 const bad=data();bad.names.names.pop();assert.ok(checkDatasets(bad).some(p=>/count/.test(p)));
 const d2=data();d2.deeds.entries[0].hadithId='missing';assert.ok(checkDatasets(d2).some(p=>/deeds/.test(p)))});
test('deeds: each cites an existing hadith and carries an explicit editorial status',()=>{
 const d=load('beneficial-deeds.json');const ids=new Set(load('hadith.json').entries.map(h=>h.id));
 for(const x of d.entries){assert.ok(ids.has(x.hadithId));assert.match(x.explanationStatus,/editorial/i)}});
test('dhikr: curated dataset has 154 verified entries across 22 balanced categories',()=>{const d=load('dhikr.json');assert.strictEqual(d.dataset.id,'muwazib-dhikr');assert.strictEqual(d.dataset.total,154);assert.strictEqual(d.entries.length,154);assert.strictEqual(d.categories.length,22);const catIds=new Set(d.categories.map(c=>c.id));assert.strictEqual(catIds.size,22);const entryIds=new Set(d.entries.map(e=>e.id));assert.strictEqual(entryIds.size,154);for(const e of d.entries){assert.match(e.id,/^dh-\d{3,}$/);assert.strictEqual(e.ver,'VERIFIED');assert.ok(e.ar&&e.bn&&e.en&&e.ref&&e.sources.length>0);assert.ok(catIds.has(e.cat));for(const cid of e.cats)assert.ok(catIds.has(cid));}for(const c of d.categories){const n=d.entries.filter(e=>e.cats.includes(c.id)).length;assert.strictEqual(c.n,n,String(c.id));}});
test('user records: valid shape accepted, bad shapes rejected',()=>{
 assert.ok(validKnowledge(emptyKnowledge()));
 assert.ok(validKnowledge({v:1,favorites:{hadith:['hdt-4560']},deedsDone:{'deed-intention':'2026-12-14'}}));
 assert.strictEqual(validKnowledge({v:2,favorites:{hadith:[]},deedsDone:{}}),false);
 assert.strictEqual(validKnowledge({v:1,favorites:{hadith:'x'},deedsDone:{}}),false);
 assert.strictEqual(validKnowledge({v:1,favorites:{surprise:[]},deedsDone:{}}),false);
 assert.strictEqual(validKnowledge({v:1,favorites:{hadith:[]},deedsDone:{x:'yesterday'}}),false);
 assert.strictEqual(validKnowledge(undefined),false)});
test('favourites and completions toggle without touching other records',()=>{
 const k=emptyKnowledge();assert.strictEqual(toggleFavorite(k,'hadith','hdt-4560'),true);assert.ok(isFavorite(k,'hadith','hdt-4560'));
 assert.strictEqual(toggleFavorite(k,'hadith','hdt-4560'),false);assert.ok(!isFavorite(k,'hadith','hdt-4560'));
 toggleDeed(k,'deed-intention','2026-12-14');assert.strictEqual(k.deedsDone['deed-intention'],'2026-12-14');toggleDeed(k,'deed-intention','2026-12-15');assert.strictEqual(k.deedsDone['deed-intention'],undefined)});
test('search matches Arabic, transliteration, English and Bangla case-insensitively',()=>{
 assert.ok(matches('allah','Allah'));assert.ok(matches('ALLAH','x','Allah'));assert.ok(matches('','anything'));assert.ok(!matches('zzz','Allah'))});
test('backup carries knowledge, rejects bad knowledge, and old backups still import',()=>{
 const s={theme:'olive',language:'bn',palette:'blue'};const k={...emptyKnowledge(),favorites:{hadith:['hdt-4560'],deeds:[],names:[]}};
 const back=parseBackup(JSON.stringify(createBackup(s,[],undefined,k)));assert.deepStrictEqual(back.knowledge,k);
 assert.throws(()=>parseBackup(JSON.stringify(createBackup(s,[],undefined,{v:1,favorites:'bad',deedsDone:{}}))),/badData/);
 const old=parseBackup(JSON.stringify(createBackup(s,[])));assert.strictEqual(old.knowledge,undefined)});
