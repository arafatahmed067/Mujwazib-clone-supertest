import test from'node:test';import assert from'node:assert';
import{buildEntry,gradeOf,chooseCategories,collect,merge,makeClient}from'../scripts/build-hadith.mjs';

/* Fixtures use the documented response shapes. The text is placeholder text for testing only; it never reaches data/. */
const rec=(id,extra={})=>({id:String(id),hadeeth:`T-${id}`,...extra});
const ar=(id,grade='صحيح.')=>rec(id,{attribution:'متفق عليه',reference:'ref',grade,explanation:undefined});
const cats=[{id:'265',title:'Virtues',hadeeths_count:'3',parent_id:'5'},{id:'5',title:'Virtues and Manners',hadeeths_count:'9',parent_id:null},
 {id:'269',title:'Heart-Softeners',hadeeths_count:'1',parent_id:'5'},{id:'267',title:'Empty',hadeeths_count:'0',parent_id:'5'},{id:'3',title:'Creed',hadeeths_count:'4',parent_id:null}];
const bnCats=[{id:'265',title:'BN-Virtues'},{id:'269',title:'BN-Heart'}];

test('grade: only صحيح is accepted, with or without the trailing full stop',()=>{
 assert.deepStrictEqual(gradeOf('صحيح.'),{grade:'Authentic',gradeBn:'সহীহ'});assert.ok(gradeOf('صحيح'));
 for(const g of['حسن.','ضعيف.','',undefined,'صحيح ومشهور؟']) assert.strictEqual(gradeOf(g),null,String(g))});

test('an entry is built only when all three records share the same id',()=>{
 const ok=buildEntry({apiId:'10',ar:ar(10),en:rec(10),bn:rec(10),topic:'T',topicBn:'B',accessed:'2026-12-14'});
 assert.strictEqual(ok.entry.id,'hdt-10');assert.strictEqual(ok.entry.grade,'Authentic');assert.strictEqual(ok.entry.gradeArabic,'صحيح.');
 assert.strictEqual(ok.entry.sourceUrl,'https://hadeethenc.com/en/browse/hadith/10');
 assert.ok(buildEntry({apiId:'10',ar:ar(10),en:rec(11),bn:rec(10),topic:'T',topicBn:'B'}).skip);
 assert.ok(buildEntry({apiId:'10',ar:ar(10),en:undefined,bn:rec(10),topic:'T',topicBn:'B'}).skip)});

test('a hadith graded حسن is skipped, never relabelled Authentic',()=>{
 const r=buildEntry({apiId:'20',ar:ar(20,'حسن.'),en:rec(20),bn:rec(20),topic:'T',topicBn:'B'});assert.ok(r.skip);assert.strictEqual(r.entry,undefined)});

test('missing translation text or category title is skipped, not filled in',()=>{
 assert.ok(buildEntry({apiId:'30',ar:ar(30),en:{id:'30'},bn:rec(30),topic:'T',topicBn:'B'}).skip);
 assert.ok(buildEntry({apiId:'30',ar:ar(30),en:rec(30),bn:rec(30),topic:'T'}).skip)});

test('categories: only subcategories of the root with records, largest first',()=>{
 assert.deepStrictEqual(chooseCategories(cats,'5').map(c=>c.id),['265','269'])});

test('collect: dedupes ids, uses Arabic grade, stops at the target, and records skips',async()=>{
 const listItems=[{id:'1',translations:['ar','en','bn']},{id:'2',translations:['ar','en']},{id:'1',translations:['ar','en','bn']},{id:'3',translations:['ar','en','bn']},{id:'4',translations:['ar','en','bn']}];
 const grades={'1':'صحيح.','3':'حسن.','4':'صحيح.'};
 const get=async(path,p)=>{
  if(path==='/categories/list/')return p.language==='en'?cats:bnCats;
  if(path==='/hadeeths/list/')return{data:p.category_id==='265'?listItems:[],meta:{last_page:1}};
  if(path==='/hadeeths/one/')return p.language==='ar'?ar(p.id,grades[p.id]):rec(p.id,{explanation:'E'});
  throw new Error('unexpected '+path)};
 const {entries,report}=await collect({get,target:10,rootId:'5',today:'2026-12-14'});
 assert.deepStrictEqual(entries.map(e=>e.id),['hdt-1','hdt-4']);
 assert.strictEqual(report.skipped['no Arabic, English and Bangla translation'],1);
 assert.strictEqual(report.skipped['Arabic grade is not صحيح'],1);
 assert.strictEqual(entries[0].topicBn,'BN-Virtues');assert.strictEqual(entries[0].explanation,'E')});

test('collect: stops exactly at the target',async()=>{
 const items=[1,2,3,4].map(i=>({id:String(i),translations:['ar','en','bn']}));
 const get=async(path,p)=>path==='/categories/list/'?(p.language==='en'?cats:bnCats):path==='/hadeeths/list/'?{data:p.category_id==='265'?items:[],meta:{last_page:1}}:rec(p.id,{grade:'صحيح.'});
 const {entries}=await collect({get,target:2,rootId:'5',today:'2026-12-14'});assert.strictEqual(entries.length,2)});

test('merge: keeps existing records and appends only new ids',()=>{
 const m=merge([{id:'hdt-1'},{id:'hdt-2'}],[{id:'hdt-2'},{id:'hdt-3'}]);assert.deepStrictEqual(m.entries.map(e=>e.id),['hdt-1','hdt-2','hdt-3']);assert.strictEqual(m.added,1)});

test('client: retries a 429 then succeeds, and fails cleanly after retries',async()=>{
 let n=0;const ok=makeClient({delayMs:0,fetchFn:async()=>(++n<2?{status:429,ok:false}:{status:200,ok:true,json:async()=>({a:1})})});
 assert.deepStrictEqual(await ok('/x/',{a:1}),{a:1});
 const bad=makeClient({delayMs:0,retries:1,fetchFn:async()=>({status:500,ok:false})});
 await assert.rejects(bad('/x/',{}),/HTTP 500/)});
