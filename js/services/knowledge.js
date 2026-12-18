/* Phase 4 Islamic knowledge: bundled datasets, validation, and the user's own favourites, completions and Hadith reading.
   Dataset text is never edited here. Every entry keeps its source fields. */
import{tx}from'./database.js';
import{validDhikrState,sanitizeDhikr}from'./dhikr.js';
export const FILES={hadith:'hadith.json','beneficial-deeds':'beneficial-deeds.json',dhikr:'dhikr.json',names:'99-names-of-allah.json'};
const GROUPS=['hadith','deeds','names'];
const id=s=>typeof s==='string'&&/^[\w-]{1,80}$/.test(s);
const str=(s,max=4000)=>typeof s==='string'&&s.trim().length>0&&s.length<=max;
const day=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s);
const GOD=/\bGod\b/;
const pad=n=>String(n).padStart(2,'0');

/* A hadith is kept only when its grade is exactly Authentic (HadeethEnc's صحيح). Anything else is rejected, never relabelled.
   The reference limit is generous: HadeethEnc gives long multi-line Arabic references for many hadith (0.13.0 fix: 200 was too small and hid 117 hadith). */
export const validHadith=h=>id(h?.id)&&str(h.ar)&&str(h.en)&&str(h.bn)&&str(h.topic,80)&&str(h.topicBn,80)&&str(h.sourceUrl,300)
 &&h.grade==='Authentic'&&str(h.gradeBn,40)&&(str(h.reference,2000)||str(h.attribution,400));
export const validDeed=(d,hadithIds)=>id(d?.id)&&str(d.title,200)&&str(d.titleBn,300)&&str(d.explanation,800)&&str(d.explanationBn,1000)
 &&str(d.category,80)&&str(d.categoryBn,80)&&hadithIds.has(d.hadithId);

/* The supplied 99 Names file: number 1–99, Arabic, English and Bangla pronunciation and meaning. */
export const validName=n=>Number.isInteger(n?.number)&&n.number>=1&&n.number<=99&&str(n.arabic,100)
 &&str(n.pronunciation?.english,80)&&str(n.pronunciation?.bangla,120)&&str(n.meaning?.english,160)&&str(n.meaning?.bangla,240);
export const normalizeName=n=>({id:`name-${pad(n.number)}`,no:n.number,arabic:n.arabic,en:n.pronunciation.english,bn:n.pronunciation.bangla,meaningEn:n.meaning.english,meaningBn:n.meaning.bangla});

/* Returns a list of problems. An empty list means the dataset is safe to show.
   The word "God" rule applies to MUWAZIB's own text (deeds, names). Hadith text is HadeethEnc's published wording and is kept verbatim, so it is not checked here. */
export function checkDatasets({hadith,deeds,names}){
 const p=[];const hs=hadith.entries;const hIds=new Set(hs.map(h=>h.id));
 if(hs.length!==hs.filter(validHadith).length)p.push('hadith: invalid entry');
 if(new Set(hs.map(h=>h.id)).size!==hs.length)p.push('hadith: duplicate id');
 const ds=deeds.entries;if(ds.some(d=>!validDeed(d,hIds)))p.push('deeds: invalid or unsourced entry');
 const ns=names.names??[];
 if(ns.length!==99)p.push('names: count is not 99');
 if(ns.some(n=>!validName(n)))p.push('names: invalid entry');
 const nums=ns.map(n=>n.number);
 if(new Set(nums).size!==nums.length||nums.some(n=>!Number.isInteger(n)||n<1||n>99))p.push('names: duplicate or out-of-range number');
 const texts=[...ds.flatMap(d=>[d.title,d.titleBn,d.explanation,d.explanationBn]),
  ...ns.flatMap(n=>[n.arabic,n.pronunciation?.english,n.pronunciation?.bangla,n.meaning?.english,n.meaning?.bangla])].filter(Boolean);
 if(texts.some(t=>GOD.test(t)))p.push('text: the word "God" appears where Allah is required');
 return p;
}

export async function loadDatasets(){
 const get=async f=>{const r=await fetch(new URL(`../../data/${f}`,import.meta.url));if(!r.ok)throw new Error('data');return r.json()};
 const [hadith,deeds,dhikr,names]=await Promise.all(Object.values(FILES).map(get));
 const problems=checkDatasets({hadith,deeds,names});
 if(problems.length)console.warn('knowledge data',problems);
 const hIds=new Set(hadith.entries.filter(validHadith).map(h=>h.id));
 return{
  hadith:{...hadith,entries:hadith.entries.filter(validHadith)},
  deeds:{...deeds,entries:deeds.entries.filter(d=>validDeed(d,hIds))},
  dhikr,
  names:{title:names.title,note:names.note,sources:names.sources,language:names.language,entries:(names.names??[]).filter(validName).map(normalizeName)},
  problems};
}

/* Loaded once per page. Views ask for it and get the same object back, so the collection is parsed only once. */
let cache=null,pending=null;
export const datasets=()=>{if(cache)return Promise.resolve(cache);
 pending??=loadDatasets().then(d=>(cache=d),e=>{throw e}).finally(()=>{pending=null});return pending};

/* The user's own records, stored under the 'knowledge' key in the existing settings store.
   v1 (0.11.0): favorites, deedsDone. v2 (0.13.0) adds hadithRead and hadithCounted. v1 records are upgraded on read and never need a migration.
   0.15.0 adds three optional fields to v2 (dhikrLog, dhikrFav, dhikrPrefs, see services/dhikr.js). The version stays 2, and an older app that reads them ignores them and keeps them. */
export const emptyKnowledge=()=>({v:2,favorites:{hadith:[],deeds:[],names:[]},deedsDone:{},hadithRead:{},hadithCounted:{}});
const dayMap=o=>typeof o==='object'&&o!==null&&!Array.isArray(o)&&Object.keys(o).length<=5000&&Object.entries(o).every(([a,b])=>id(a)&&day(b));
export function validKnowledge(k){try{
 if(k.v!==1&&k.v!==2)return false;
 if(typeof k.favorites!=='object'||k.favorites===null||Array.isArray(k.favorites))return false;
 if(!Object.keys(k.favorites).every(g=>GROUPS.includes(g)))return false;
 if(!GROUPS.every(g=>Array.isArray(k.favorites[g]??[])&&(k.favorites[g]??[]).length<=500&&(k.favorites[g]??[]).every(id)))return false;
 if(typeof k.deedsDone!=='object'||k.deedsDone===null||Array.isArray(k.deedsDone))return false;
 if(!Object.entries(k.deedsDone).every(([a,b])=>id(a)&&day(b)))return false;
 if(k.v===2)return dayMap(k.hadithRead)&&dayMap(k.hadithCounted)&&validDhikrState(k);
 return k.hadithRead===undefined&&k.hadithCounted===undefined}catch{return false}}
/* Returns a v2 copy. Any hadith marked read is also counted, so the permanent daily record can never lose a read Hadith. */
export function upgradeKnowledge(k){const o=structuredClone(k);o.v=2;o.hadithRead??={};o.hadithCounted??={};
 for(const[h,d]of Object.entries(o.hadithRead))o.hadithCounted[h]??=d;return sanitizeDhikr(o)}
export const toggleFavorite=(k,group,item)=>{const list=k.favorites[group]??=[];const i=list.indexOf(item);if(i<0)list.push(item);else list.splice(i,1);return i<0};
export const toggleDeed=(k,item,today)=>{if(k.deedsDone[item])delete k.deedsDone[item];else k.deedsDone[item]=today};
export const isFavorite=(k,group,item)=>(k?.favorites?.[group]??[]).includes(item);
/* Marks a Hadith read or unread (toggle). A Hadith is counted toward a day only the first time it is ever read:
   hadithCounted is never reduced, so unmarking does not undo a completed day and re-reading never counts twice. Returns the new read state. */
export function setHadithRead(k,hid,today){
 if(k.hadithRead[hid]){delete k.hadithRead[hid];return false}
 k.hadithRead[hid]=today;k.hadithCounted[hid]??=today;return true}
export const isHadithRead=(k,hid)=>!!k?.hadithRead?.[hid];

/* Simple case-insensitive search across the given text fields. Arabic is matched as typed. */
export const matches=(query,...fields)=>{const q=query.trim().toLowerCase();return!q||fields.some(f=>String(f??'').toLowerCase().includes(q))};

/* Storage: one serialized read-modify-write under the 'knowledge' key, like Tasbih. */
let state=null,chain=Promise.resolve();
const readRecord=g=>validKnowledge(g??{})?upgradeKnowledge(g):emptyKnowledge();
export const knowledgeLoad=async()=>{await tx(['settings'],'readonly',s=>{const g=s.get('knowledge');g.onsuccess=()=>{state=readRecord(g.result)}});return state??emptyKnowledge()};
export const knowledgeChange=fn=>chain=chain.catch(()=>{}).then(async()=>{let next;await tx(['settings'],'readwrite',s=>{const g=s.get('knowledge');g.onsuccess=()=>{const cur=readRecord(g.result);fn(cur);s.put(cur,'knowledge');next=cur}});return state=next});
export const knowledgeState=()=>state??emptyKnowledge();
