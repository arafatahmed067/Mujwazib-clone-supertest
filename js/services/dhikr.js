/* Daily Dhikr library (0.15.0): the bundled DeenOne dataset, search, and the user's own records.
   The dataset is read from data/deenone-duas.json, which scripts/build-dhikr.mjs makes from the source file. Text is never edited here.
   The user's records (favourites, daily completion, display choices) are optional fields of the existing 'knowledge' record, so they are
   covered by the existing backup, restore and undo, and no new storage key or IndexedDB store is needed.
   Days are local YYYY-MM-DD strings from tracker.iso, never UTC. Pure functions only; storage is done by services/knowledge.js. */
import{isDate}from'./tracker.js';

export const ID=/^(?:dk-\d{1,5}|dh-\d{3})$/;
export const PAGE_SIZE=60;
const MAX_DAYS=4000,MAX_PER_DAY=600,MAX_FAV=600;

/* ---------- dataset ---------- */
const text=s=>typeof s==='string'?s:'';
/* Keeps every record that can be identified. Missing optional fields stay empty strings and are reported, never filled in. */
export function prepare(raw){
 const problems=[];
 if(!raw||!Array.isArray(raw.entries)||!Array.isArray(raw.categories))throw new Error('dhikr data');
 const categories=raw.categories.filter(c=>Number.isInteger(c?.id)).map(c=>({id:c.id,name:text(c.name),nameEn:text(c.nameEn),n:0}));
 const catById=new Map(categories.map(c=>[c.id,c]));
 const entries=[],byId=new Map();
 for(const r of raw.entries){
  if(!ID.test(r?.id)||!Number.isInteger(r.gid)||byId.has(r.id)){problems.push(r?.id??'?');continue}
  const e={id:r.id,gid:r.gid,sid:Number.isInteger(r.sid)?r.sid:r.gid,cats:(Array.isArray(r.cats)?r.cats:[]).filter(c=>catById.has(c)),name:text(r.name),chapter:text(r.chapter),grp:text(r.grp)||text(r.chapter)||text(r.name),inh:!!r.inh,
   tags:Array.isArray(r.tags)?r.tags.map(text).join(' '):text(r.tags),ar:text(r.ar),tr:text(r.tr),bn:text(r.bn),en:text(r.en),ref:text(r.ref),flags:Array.isArray(r.flags)?r.flags:[],
   ver:text(r.ver),srcs:Array.isArray(r.srcs)?r.srcs.filter(x=>typeof x==='string'):[],sources:Array.isArray(r.sources)?r.sources:[],authenticity:r.authenticity&&typeof r.authenticity==='object'?r.authenticity:null,
   occasion:text(r.occasion),count:Number.isInteger(r.count)&&r.count>0?r.count:null,countNote:text(r.countNote),trSource:text(r.trSource),note:text(r.note),rep:Number.isInteger(r.rep)&&r.rep>0?r.rep:(Number.isInteger(r.count)&&r.count>0?r.count:0)};
  e.cat=catById.has(r.cat)?r.cat:e.cats[0]??null;
  if(!e.cats.length&&e.cat!==null)e.cats=[e.cat];
  e.idx=entries.length;entries.push(e);byId.set(e.id,e);
  for(const c of e.cats)catById.get(c).n++;
 }
 const byCat=new Map(categories.map(c=>[c.id,[]]));
 for(const e of entries)for(const c of e.cats)byCat.get(c).push(e);
 const rank=new Map(categories.map((c,i)=>[c.id,i]));
 return{meta:raw.dataset??{},isCurated:entries.some(e=>e.id.startsWith('dh-')),categories,catById,entries,byId,byCat,rank,problems,total:entries.length}}

/* Migrate old saved IDs only when both Arabic text and reference match uniquely. Ambiguous or unmatched records remain untouched. */
export function buildLegacyIdMap(oldDs,newDs){
 const key=e=>`${norm(e.ar)}\u0000${norm(e.ref)}`;
 const next=new Map(),previous=new Map();
 for(const e of newDs.entries){if(!e.ar||!e.ref)continue;const k=key(e);next.set(k,[...(next.get(k)??[]),e.id])}
 for(const e of oldDs.entries){if(!e.ar||!e.ref)continue;const k=key(e);previous.set(k,[...(previous.get(k)??[]),e.id])}
 const map={};for(const[k,ids]of previous){const hits=next.get(k);if(ids.length===1&&hits?.length===1)map[ids[0]]=hits[0]}
 return map}
export function migrateDhikrState(k,ds){const map=ds?.legacyIdMap??{};if(!Object.keys(map).length)return 0;let changed=0;
 if(k.dhikrLog&&typeof k.dhikrLog==='object')for(const day of Object.keys(k.dhikrLog)){const before=k.dhikrLog[day],after=[...new Set(before.map(id=>map[id]??id))];changed+=before.filter(id=>map[id]).length;if(after.length)k.dhikrLog[day]=after;else delete k.dhikrLog[day]}
 if(Array.isArray(k.dhikrFav)){const before=k.dhikrFav;k.dhikrFav=[...new Set(before.map(id=>map[id]??id))];changed+=before.filter(id=>map[id]).length}
 return changed}

let cache=null,pending=null;
export async function loadDhikr(fetcher=fetch){
 if(cache)return cache;
 pending??=(async()=>{const r=await fetcher(new URL('../../data/dhikr.json',import.meta.url));if(!r.ok)throw new Error('dhikr data');const candidate=await r.json();
  const legacyResponse=await fetcher(new URL('../../data/deenone-duas.json',import.meta.url));
  if(Array.isArray(candidate?.entries)&&candidate.entries.length){const current=prepare(candidate);if(!current.total)throw new Error('curated dhikr has no valid entries');if(legacyResponse.ok){const old=prepare(await legacyResponse.json());current.legacyIdMap=buildLegacyIdMap(old,current)}return current}
  if(!legacyResponse.ok)throw new Error('dhikr data');return prepare(await legacyResponse.json())})()
  .then(d=>(cache=d),e=>{pending=null;throw e});
 return pending}
export const dhikrData=()=>cache;

/* ---------- search ---------- */
const AR_MARKS=/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u08D3-\u08FF]/g;
/* Folds text so that people can find things without typing every vowel mark or exact spelling variant:
   Arabic marks and tatweel removed, alef/yeh/kaf/teh-marbuta forms unified; Bangla ZWNJ/ZWJ, hasanta (so যিকর matches যিক্‌র), ী/ূ folded to ি/ু, and apostrophe variants removed;
   Bangla and Arabic-Indic digits turned into ASCII digits; case folded. Used on both the query and the text, so both sides agree. */
export function norm(s){
 return String(s??'').normalize('NFC').replace(AR_MARKS,'').replace(/\u0640/g,'')
  .replace(/[\u0622\u0623\u0625\u0671]/g,'\u0627').replace(/[\u0649\u06CC]/g,'\u064A').replace(/\u06A9/g,'\u0643').replace(/\u0629/g,'\u0647')
  .replace(/[\u200c\u200d\u200e\u200f\ufeff]/g,'').replace(/\u09CD/g,'').replace(/\u09C0/g,'\u09BF').replace(/\u09C2/g,'\u09C1').replace(/[‘’ʼʻ´`'"“”]/g,'')
  .replace(/[\u09E6-\u09EF]/g,c=>String(c.charCodeAt(0)-0x09E6)).replace(/[\u0660-\u0669]/g,c=>String(c.charCodeAt(0)-0x0660))
  .toLowerCase().replace(/\s+/g,' ').trim()}
const blobs=new WeakMap();
export function blob(e,ds){let b=blobs.get(e);if(b===undefined){
 b=norm([e.id,e.name,e.chapter,e.grp,e.tags,e.tr,e.bn,e.en,e.ref,e.ar,'dk'+e.gid,e.gid,e.occasion,e.countNote,e.note,e.trSource,...e.srcs,...e.sources.flatMap(s=>[s.name,s.reference,s.url,...(Array.isArray(s.grades)?s.grades:[]).flatMap(g=>[g.grade,g.gradedBy])]),...e.cats.map(c=>{const k=ds.catById.get(c);return k?k.name+' '+k.nameEn:''})].join(' '));blobs.set(e,b)}return b}
export const terms=q=>norm(String(q??'').replace(/\bdk[-\s]?(\d+)/gi,'dk$1')).split(' ').filter(Boolean);

/* ---------- listing ---------- */
export const SORTS=['id','category','chapter'];
export const STATUSES=['all','todo','done','fav'];
/* opts: {q, cat, grp, status, sort}. k is the knowledge record, day the local day. Returns entries in display order. */
export function list(ds,opts,k,day){
 const{q='',cat=null,grp=null,status='all',sort='id'}=opts,ts=terms(q);
 let out=cat!==null&&cat!==undefined?ds.byCat.get(cat)??[]:ds.entries;
 const done=status==='done'||status==='todo'?doneOn(k,day):null;
 out=out.filter(e=>(grp===null||grp===undefined||e.grp===grp)
  &&(status==='all'||(status==='done'&&done.has(e.id))||(status==='todo'&&!done.has(e.id))||(status==='fav'&&isFav(k,e.id)))
  &&(!ts.length||ts.every(t=>blob(e,ds).includes(t))));
 if(sort==='id')return[...out].sort((a,b)=>a.gid-b.gid);
 if(cat===null||cat===undefined)return[...out].sort((a,b)=>(ds.rank.get(a.cat)??99)-(ds.rank.get(b.cat)??99)||a.idx-b.idx);
 return[...out].sort((a,b)=>a.idx-b.idx)}
/* Chapters that exist inside a category (or everywhere), in source order. */
export function groupsOf(ds,cat=null){const seen=new Set(),out=[];for(const e of cat===null?ds.entries:ds.byCat.get(cat)??[])if(!seen.has(e.grp)){seen.add(e.grp);out.push(e.grp)}return out}

/* Daily occasions. Each one is a real chapter of the source (matched by its Bangla chapter name inside the category that holds it).
   The source keeps morning and evening together in one chapter, so they are one occasion here too. */
export const OCCASIONS=[
 {key:'morning-evening',cat:2,starts:'সকাল ও বিকাল'},
 {key:'waking',cat:1,starts:'ঘুম থেকে জেগে'},
 {key:'sleep',cat:1,starts:'ঘুমানোর'},
 {key:'after-salah',cat:8,starts:'সালাম ফিরানোর পর'}];
const CURATED_OCCASIONS=[
 {key:'waking',cat:1},{key:'morning',cat:2},{key:'evening',cat:3},
 {key:'sleep',cat:4},{key:'after-salah',cat:10}];
export const occasions=ds=>ds?.isCurated?CURATED_OCCASIONS.filter(o=>ds.catById.has(o.cat)):OCCASIONS.filter(o=>ds?.catById.has(o.cat));
export const occasionOf=key=>[...OCCASIONS,...CURATED_OCCASIONS].find(o=>o.key===key)??null;
export const dailyCats=ds=>(ds?.isCurated?[1,2,3,4,10]:[2,8,1]).filter(c=>ds?.catById.has(c));
export const otherCats=ds=>ds.categories.filter(c=>!dailyCats(ds).includes(c.id));
export function occasionEntries(ds,key){const o=occasions(ds).find(x=>x.key===key);if(!o)return[];
 if(ds.isCurated)return ds.byCat.get(o.cat)??[];
 const s=norm(o.starts);return(ds.byCat.get(o.cat)??[]).filter(e=>e.cat===o.cat&&norm(e.grp).startsWith(s))}

/* ---------- routes inside #knowledge/dhikr/<id> ---------- */
export function parseDhikrId(id){
 if(!id)return{view:'home'};
 if(id==='all')return{view:'all'};
 let m;
 if((m=/^c-(\d{1,3})$/.exec(id)))return{view:'cat',cat:+m[1]};
 if((m=/^o-([a-z-]{1,24})$/.exec(id))&&occasionOf(m[1]))return{view:'occasion',key:m[1]};
 if(ID.test(id))return{view:'entry',id};
 return{view:'home',unknown:true}}

/* ---------- the user's records, kept inside the knowledge record ---------- */
const DISPLAY=['auto','on','off'];
export const AR_SIZES=[1.45,1.7,1.95,2.3,2.75];
export const defaultPrefs=()=>({arSize:2,en:'auto'});
const isObj=o=>typeof o==='object'&&o!==null&&!Array.isArray(o);
/* True when the optional Dhikr fields are absent or well formed. Duplicates are tolerated here and removed by sanitizeDhikr. */
export function validDhikrState(k){try{
 if(k.dhikrLog!==undefined){
  if(!isObj(k.dhikrLog)||Object.keys(k.dhikrLog).length>MAX_DAYS)return false;
  for(const[d,a]of Object.entries(k.dhikrLog))if(!isDate(d)||!Array.isArray(a)||a.length>MAX_PER_DAY||!a.every(x=>ID.test(x)))return false}
 if(k.dhikrFav!==undefined&&(!Array.isArray(k.dhikrFav)||k.dhikrFav.length>MAX_FAV||!k.dhikrFav.every(x=>ID.test(x))))return false;
 if(k.dhikrPrefs!==undefined){const p=k.dhikrPrefs;
  if(!isObj(p)||(p.arSize!==undefined&&!(Number.isInteger(p.arSize)&&p.arSize>=1&&p.arSize<=AR_SIZES.length))||(p.en!==undefined&&!DISPLAY.includes(p.en)))return false}
 return true}catch{return false}}
/* Removes duplicates and empty days in place. Called on a copy by upgradeKnowledge. */
export function sanitizeDhikr(o){
 if(isObj(o.dhikrLog)){for(const d of Object.keys(o.dhikrLog)){const u=[...new Set(o.dhikrLog[d])];if(u.length)o.dhikrLog[d]=u;else delete o.dhikrLog[d]}}
 if(Array.isArray(o.dhikrFav))o.dhikrFav=[...new Set(o.dhikrFav)];
 return o}

export const doneOn=(k,day)=>new Set(k?.dhikrLog?.[day]??[]);
export const isDone=(k,id,day)=>(k?.dhikrLog?.[day]??[]).includes(id);
/* Marks or unmarks one entry for one day. Only that day changes: other days, which are the history, are never touched. Returns the new state. */
export function toggleDone(k,id,day){
 const log=k.dhikrLog??={},a=log[day]??=[],i=a.indexOf(id);
 if(i<0){a.push(id);return true}
 a.splice(i,1);if(!a.length)delete log[day];return false}
/* Lifetime view of one entry: on how many different days it was completed, and the latest of them. */
export function history(k,id){let days=0,last=null;for(const[d,a]of Object.entries(k?.dhikrLog??{}))if(a.includes(id)){days++;if(!last||d>last)last=d}return{days,last}}
export function totals(k,day){const log=k?.dhikrLog??{};let all=0,active=0;for(const a of Object.values(log)){all+=a.length;active++}return{today:(log[day]??[]).length,all,activeDays:active}}
export const isFav=(k,id)=>(k?.dhikrFav??[]).includes(id);
export function toggleFav(k,id){const a=k.dhikrFav??=[],i=a.indexOf(id);if(i<0){a.push(id);return true}a.splice(i,1);return false}
export function prefs(k){const p=k?.dhikrPrefs??{};return{arSize:Number.isInteger(p.arSize)&&p.arSize>=1&&p.arSize<=AR_SIZES.length?p.arSize:2,en:DISPLAY.includes(p.en)?p.en:'auto'}}
export function setPref(k,key,value){const p=k.dhikrPrefs??={};if(key==='arSize'&&Number.isInteger(value))p.arSize=Math.min(AR_SIZES.length,Math.max(1,value));else if(key==='en'&&DISPLAY.includes(value))p.en=value}
/* English is shown by default when the app is in English, and tucked behind a button when the app is in Bangla. */
export const showEnglish=(k,lang)=>{const e=prefs(k).en;return e==='on'||(e==='auto'&&lang==='en')}

/* Progress of a set of entries for one day. */
export function progressOf(entries,k,day){const d=doneOn(k,day);let n=0;for(const e of entries)if(d.has(e.id))n++;return{done:n,total:entries.length,pct:entries.length?Math.round(n*100/entries.length):0}}

/* ---------- what the source leaves empty ---------- */
export function gaps(e){const g=[];if(!e.ar)g.push('ar');if(!e.tr)g.push('tr');if(!e.bn)g.push('bn');if(!e.ref)g.push('ref');return g}
/* The English field is shown only when it really holds English (19 records repeat their Bangla title there). */
export const hasEnglish=e=>!!e.en&&/[A-Za-z]/.test(e.en);
