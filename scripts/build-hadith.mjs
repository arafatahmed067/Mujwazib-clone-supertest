#!/usr/bin/env node
/* Builds or extends data/hadith.json from the official HadeethEnc.com API (https://hadeethenc.com/api/v1).
   Run this on your own machine (Node 18+, internet access):
     node scripts/build-hadith.mjs --target 120
   It never edits, translates or invents text. A hadith is written only when:
     - its Arabic record has grade exactly "صحيح" (kept as the Arabic grade, shown as Authentic), and
     - Arabic, English and Bangla records exist under the same API id, and
     - each record returns the same id that was requested.
   Existing entries in data/hadith.json are kept; new ids are appended. Nothing is removed. */
import{readFileSync,writeFileSync}from'node:fs';
import{fileURLToPath,pathToFileURL}from'node:url';

export const BASE='https://hadeethenc.com/api/v1';
export const GRADE_MAP={'صحيح':{grade:'Authentic',gradeBn:'সহীহ'}};
const PUBLISHER='HadeethEnc.com - Encyclopedia of Translated Prophetic Hadiths';
const TERMS='HadeethEnc republishing terms: no modification, addition or deletion of the content; clearly cite HadeethEnc.com; mention the version; keep version information; notify the source of notes on translations; update to the latest version; no inappropriate advertising.';
const text=s=>typeof s==='string'&&s.trim().length>0;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));

/* Grade check on the Arabic grade only. Trailing full stop and spaces are ignored for matching. The stored value stays verbatim. */
export const gradeOf=g=>GRADE_MAP[String(g??'').trim().replace(/[.\s]+$/u,'')]??null;

/* Builds one dataset entry from the three records for the same id. Returns {entry} or {skip}. */
export function buildEntry({apiId,ar,en,bn,topic,topicBn,accessed}){
 const want=String(apiId);
 for(const [name,rec] of [['ar',ar],['en',en],['bn',bn]]) if(!rec||String(rec.id)!==want) return{skip:`${name} record id mismatch or missing`};
 const g=gradeOf(ar.grade);
 if(!g) return{skip:'Arabic grade is not صحيح'};
 if(!text(ar.hadeeth)||!text(en.hadeeth)||!text(bn.hadeeth)) return{skip:'missing hadith text in one language'};
 if(!text(topic)||!text(topicBn)) return{skip:'missing category title in English or Bangla'};
 const entry={
  id:`hdt-${want}`,hadeethencId:want,topic,topicBn,
  attribution:text(ar.attribution)?ar.attribution:undefined,
  referenceAr:text(ar.reference)?ar.reference:undefined,
  gradeArabic:ar.grade,grade:g.grade,gradeBn:g.gradeBn,
  ar:ar.hadeeth,en:en.hadeeth,bn:bn.hadeeth,
  explanation:text(en.explanation)?en.explanation:undefined,
  explanationBn:text(bn.explanation)?bn.explanation:undefined,
  sourceUrl:`https://hadeethenc.com/en/browse/hadith/${want}`,
  sourceUrlBn:`https://hadeethenc.com/bn/browse/hadith/${want}`,
  accessed};
 for(const k of Object.keys(entry)) if(entry[k]===undefined) delete entry[k];
 return{entry};
}

/* Categories under a root, largest first. The root itself is not used: its subcategories are the topics. */
export const chooseCategories=(enList,rootId)=>enList.filter(c=>String(c.parent_id)===String(rootId)&&Number(c.hadeeths_count)>0)
 .sort((a,b)=>Number(b.hadeeths_count)-Number(a.hadeeths_count));

/* HTTP client with a fixed pause between calls and a retry on rate limiting or server errors. */
export function makeClient({fetchFn=globalThis.fetch,delayMs=300,retries=3,log=()=>{}}={}){
 return async function get(path,params){
  const url=new URL(BASE+path);for(const[k,v]of Object.entries(params))url.searchParams.set(k,String(v));
  for(let attempt=0;;attempt++){
   await sleep(delayMs);
   let r;
   try{r=await fetchFn(url.href,{headers:{accept:'application/json'},signal:AbortSignal.timeout(20000)})}
   catch(e){if(attempt<retries){log(`retry ${url.pathname} (${e.message})`);await sleep(1000*(attempt+1));continue}throw e}
   if((r.status===429||r.status>=500)&&attempt<retries){log(`retry ${url.pathname} (${r.status})`);await sleep(2000*(attempt+1));continue}
   if(!r.ok)throw new Error(`HTTP ${r.status} for ${url.pathname}`);
   return r.json();
  }
 };
}

/* Walks the chosen categories and gathers up to `target` complete records. Each id is attempted once. */
export async function collect({get,target,rootId='5',today,log=()=>{},seen=new Set()}){
 const enList=await get('/categories/list/',{language:'en'});
 const bnList=await get('/categories/list/',{language:'bn'});
 const bnTitle=new Map(bnList.map(c=>[String(c.id),c.title]));
 const out=[];const report={listed:0,skipped:{}};
 const skip=r=>report.skipped[r]=(report.skipped[r]??0)+1;
 for(const c of chooseCategories(enList,rootId)){
  if(out.length>=target)break;
  for(let page=1;out.length<target;page++){
   const res=await get('/hadeeths/list/',{language:'en',category_id:c.id,page,per_page:50});
   const items=res.data??[];
   if(!items.length)break;
   for(const it of items){
    if(out.length>=target)break;
    report.listed++;
    const apiId=String(it.id);
    if(seen.has(apiId))continue;
    seen.add(apiId);
    const langs=it.translations??[];
    if(!['ar','en','bn'].every(l=>langs.includes(l))){skip('no Arabic, English and Bangla translation');continue}
    const ar=await get('/hadeeths/one/',{language:'ar',id:apiId});
    if(!gradeOf(ar?.grade)){skip('Arabic grade is not صحيح');continue}
    const en=await get('/hadeeths/one/',{language:'en',id:apiId});
    const bn=await get('/hadeeths/one/',{language:'bn',id:apiId});
    const built=buildEntry({apiId,ar,en,bn,topic:c.title,topicBn:bnTitle.get(String(c.id)),accessed:today});
    if(built.skip){skip(built.skip);continue}
    out.push(built.entry);
    log(`+ ${built.entry.id} (${out.length}/${target})`);
   }
   if(page>=Number(res.meta?.last_page??page))break;
  }
 }
 return{entries:out,report};
}

/* Merges new entries into the existing dataset by id. Existing records are never overwritten or removed. */
export function merge(existing,incoming){
 const ids=new Set(existing.map(e=>e.id));const added=incoming.filter(e=>!ids.has(e.id));
 return{entries:[...existing,...added],added:added.length};
}

async function main(){
 const args=Object.fromEntries(process.argv.slice(2).reduce((a,v,i,arr)=>v.startsWith('--')?[...a,[v.slice(2),arr[i+1]]]:a,[]));
 const target=Number(args.target??120),root=args.root??'5';
 const out=args.out??fileURLToPath(new URL('../data/hadith.json',import.meta.url));
 const current=JSON.parse(readFileSync(out,'utf8'));
 const today=new Date().toISOString().slice(0,10);
 const get=makeClient({log:m=>console.log(m)});
 const seen=new Set(current.entries.map(e=>e.hadeethencId??e.id.replace(/^hdt-/,'')));
 console.log(`Existing records: ${current.entries.length}. Target new records: ${target}. Root category: ${root}.`);
 const {entries,report}=await collect({get,target,rootId:root,today,log:m=>console.log(m),seen});
 const {entries:all,added}=merge(current.entries,entries);
 const dataset={...current.dataset,
  version:'0.11.1-p4',publisher:PUBLISHER,source:BASE,languages:['ar','en','bn'],lastVerified:today,
  translationVersion:'No version number is shown on the source pages; recorded as accessed '+today+'.',
  terms:TERMS,
  licenceNote:'Text is reproduced unchanged from HadeethEnc.com. Grades are the Arabic grade from the same API id, kept verbatim. MUWAZIB adds no notes to hadith text.',
  status:`${all.length} records. Generated by scripts/build-hadith.mjs from HadeethEnc categories under root ${root}. Each record has Arabic, English and Bangla text under the same API id and an Arabic grade of صحيح. Personal review by the maintainer is separate from this API grading.`};
 writeFileSync(out,JSON.stringify({dataset,entries:all},null,2)+'\n','utf8');
 console.log(`\nAdded ${added} records. Total ${all.length}. Output: ${out}`);
 console.log('Skipped:',report.skipped);
 console.log(`Listed in API pages: ${report.listed}`);
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error(e);process.exit(1)});
