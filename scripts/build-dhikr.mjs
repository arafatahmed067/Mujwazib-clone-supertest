/* Builds data/deenone-duas.json (the bundled Daily Dhikr library) from the DeenOne dataset, and writes the import report.
   Usage:  node scripts/build-dhikr.mjs [--src data/source/deenone_all_duas.json] [--url <raw json url>] [--date YYYY-MM-DD]
   Source: https://github.com/riadmonir/dua-api  (file deenone_all_duas.json; the README still names it hisnul_muslim_all_duas.json, which now returns 404).
   Rules this script follows:
   - Every source record is kept. Nothing is dropped because an optional field is empty; such records are flagged and counted.
   - Text is copied unchanged. The only edit is removing the invisible U+FEFF (byte order mark) that 6 Arabic fields carry, and that is reported.
   - Nothing is invented: no translations, references, repetition counts or categories are added.
   - `grp` (browse group) is derived, and kept apart from the source `chapter`: when a record's chapter is blank it takes the chapter of the
     record immediately before it in the source, if that one is in the same primary category. The source writes a chapter on the first record of a run only. */
import{readFileSync,writeFileSync,mkdirSync}from'node:fs';
import{createHash}from'node:crypto';
import{dirname,resolve}from'node:path';
import{fileURLToPath,pathToFileURL}from'node:url';

const has=s=>typeof s==='string'&&s.trim().length>0;
const LATIN=/[A-Za-z]/;
const BOM=/\ufeff/g;

export function buildDhikr(raw,{date='',sourceUrl='',sha256=''}={}){
 const problems=[];
 if(!raw||!Array.isArray(raw.duas)||!Array.isArray(raw.categories))throw new Error('Unexpected source shape: need "duas" and "categories" arrays');
 const cats=raw.categories.map(c=>({id:c.id,name:c.name,nameEn:c.name_en??'',declared:c.dua_count??null}));
 const catIds=new Set(cats.map(c=>c.id));
 const dupGid=[],dupSid=[],seenG=new Set(),seenS=new Set();
 const entries=[];let prev=null,prevGrp=null;
 const stat={bomRemoved:[],missing:{arabic:[],bangla:[],transliteration:[],english:[],reference:[],category:[],name:[],chapter:[],tags:[]},englishNotEnglish:[],malformed:[],multiCategory:0,chapterInherited:0,idDiffers:0};
 for(const r of raw.duas){
  const gid=r?.global_id;
  if(!Number.isInteger(gid)||gid<1){stat.malformed.push({row:entries.length,why:'global_id is not a positive integer'});continue}
  if(seenG.has(gid))dupGid.push(gid);seenG.add(gid);
  if(Number.isInteger(r.id)){if(seenS.has(r.id))dupSid.push(r.id);seenS.add(r.id);if(r.id!==gid)stat.idDiffers++}
  const catsOf=Array.isArray(r.category_ids)&&r.category_ids.length?r.category_ids:(Number.isInteger(r.category_id)?[r.category_id]:[]);
  const cat=Number.isInteger(r.category_id)?r.category_id:catsOf[0]??null;
  const issues=[];
  if(!catsOf.length||catsOf.some(c=>!catIds.has(c)))issues.push('unknown or missing category');
  if(catsOf.length>1)stat.multiCategory++;
  let ar=typeof r.arabic==='string'?r.arabic:'';
  if(BOM.test(ar)){stat.bomRemoved.push(gid);ar=ar.replace(BOM,'')}BOM.lastIndex=0;
  const e={id:'dk-'+gid,gid,sid:Number.isInteger(r.id)?r.id:gid,cat,cats:catsOf,name:r.name??'',chapter:r.chapter??'',grp:'',tags:r.tags??'',ar,tr:r.transliteration??'',bn:r.translation??'',en:r.english??'',ref:r.reference??''};
  const flags=[];
  const miss=(k,field,flag)=>{if(!has(field)){stat.missing[k].push(gid);if(flag)flags.push(flag)}};
  miss('arabic',e.ar,'no-arabic');miss('bangla',e.bn,'no-bangla');miss('transliteration',e.tr,'no-translit');miss('english',e.en,'no-english');
  miss('reference',e.ref,'no-reference');miss('name',e.name,'');miss('chapter',e.chapter,'');miss('tags',e.tags,'');
  if(!catsOf.length)stat.missing.category.push(gid);
  if(has(e.en)&&!LATIN.test(e.en)){stat.englishNotEnglish.push(gid);flags.push('english-not-english')}
  if(has(e.chapter)){e.grp=e.chapter}
  else if(prev&&prev.cat===cat&&prevGrp){e.grp=prevGrp;e.inh=true;stat.chapterInherited++}
  else{e.grp=e.name.replace(/\s*#\s*[০-৯0-9]+\s*$/,'').trim()}
  if(flags.length)e.flags=flags;
  if(issues.length)stat.malformed.push({gid,why:issues.join('; ')});
  entries.push(e);prev=e;prevGrp=e.grp;
 }
 // Category membership counts come from category_ids (a dua can belong to several categories).
 const member=new Map(cats.map(c=>[c.id,0]));
 for(const e of entries)for(const c of e.cats)if(member.has(c))member.set(c,member.get(c)+1);
 for(const c of cats)c.n=member.get(c.id);
 const gids=entries.map(e=>e.gid),lo=Math.min(...gids),hi=Math.max(...gids);
 const gaps=[];for(let i=lo;i<=hi;i++)if(!seenG.has(i))gaps.push(i);
 const arabicGroups=new Map();for(const e of entries)if(has(e.ar)){const k=e.ar.replace(/\s+/g,' ');arabicGroups.set(k,[...(arabicGroups.get(k)??[]),e.gid])}
 const sameArabic=[...arabicGroups.values()].filter(v=>v.length>1);
 const noTashkeel=entries.filter(e=>has(e.ar)&&!/[\u064B-\u0652]/.test(e.ar)).map(e=>e.gid);
 const dataset={id:'deenone-duas',version:'0.15.0-1',source:'DeenOne Dua API (github.com/riadmonir/dua-api), deenone_all_duas.json',sourceUrl,
  retrieved:date,sourceSha256:sha256,license:'MIT, as stated in the source repository README',declaredTotal:raw.total_duas??null,
  status:'Imported unchanged from the source. MUWAZIB has not independently verified or graded these texts or references; they are shown exactly as the source supplies them.'};
 const report={generatedFor:'MUWAZIB 0.15.0',dataset,
  counts:{declaredTotal:raw.total_duas??null,recordsInSource:raw.duas.length,imported:entries.length,notImported:raw.duas.length-entries.length,categories:cats.length,
   distinctChapters:new Set(entries.map(e=>e.grp)).size,entriesInSeveralCategories:stat.multiCategory,sourceChapterBlank:stat.missing.chapter.length,chapterTakenFromPreviousRecord:stat.chapterInherited,
   globalIdMin:lo,globalIdMax:hi,sourceIdDiffersFromGlobalId:stat.idDiffers},
  problems:{duplicateGlobalIds:dupGid,duplicateSourceIds:dupSid,globalIdGapsInRange:gaps,malformed:stat.malformed,
   categoryCountMismatch:cats.filter(c=>c.declared!==null&&c.declared!==c.n).map(c=>({id:c.id,declared:c.declared,actual:c.n}))},
  missingFields:{arabic:stat.missing.arabic,bangla:stat.missing.bangla,transliteration:stat.missing.transliteration,english:stat.missing.english,reference:stat.missing.reference,
   category:stat.missing.category,title:stat.missing.name,chapter:stat.missing.chapter.length,tags:stat.missing.tags.length},
  notes:{englishFieldHoldsNoEnglish:stat.englishNotEnglish,arabicWithoutAnyTashkeel:noTashkeel,byteOrderMarkRemovedFromArabic:stat.bomRemoved,
   groupsOfEntriesSharingIdenticalArabic:sameArabic.length,sharedArabicGroups:sameArabic},
  categories:cats.map(c=>({id:c.id,name:c.name,nameEn:c.nameEn,declared:c.declared,imported:c.n}))};
 return{data:{dataset,categories:cats,entries},report};
}

const stringify=d=>`{"dataset":${JSON.stringify(d.dataset)},\n"categories":${JSON.stringify(d.categories)},\n"entries":[\n${d.entries.map(e=>JSON.stringify(e)).join(',\n')}\n]}\n`;

export function reportMarkdown(r){
 const list=a=>a.length?a.join(', '):'none';
 const c=r.counts,m=r.missingFields,p=r.problems,n=r.notes;
 return`# Daily Dhikr import report (MUWAZIB 0.15.0)

Generated by \`node scripts/build-dhikr.mjs\`. Source: ${r.dataset.source}.
Source file SHA-256: \`${r.dataset.sourceSha256}\`. Retrieved: ${r.dataset.retrieved}.

## Counts
| Item | Value |
|---|---|
| Total the source file declares (\`total_duas\`) | ${c.declaredTotal} |
| Records actually found in the source | ${c.recordsInSource} |
| Records imported | ${c.imported} |
| Records not imported | ${c.notImported} |
| Categories | ${c.categories} |
| Distinct browse groups (chapters) | ${c.distinctChapters} |
| Entries that belong to more than one category | ${c.entriesInSeveralCategories} |
| Global ID range | ${c.globalIdMin} to ${c.globalIdMax} |
| Source \`id\` differs from \`global_id\` | ${c.sourceIdDiffersFromGlobalId} records |

## Integrity
| Check | Result |
|---|---|
| Duplicate global IDs | ${list(p.duplicateGlobalIds)} |
| Duplicate source IDs | ${list(p.duplicateSourceIds)} |
| Gaps in the global ID range | ${list(p.globalIdGapsInRange)} |
| Malformed records | ${p.malformed.length?JSON.stringify(p.malformed):'none'} |
| Category counts that differ from the source's declared counts | ${p.categoryCountMismatch.length?JSON.stringify(p.categoryCountMismatch):'none'} |

## Missing fields (kept in the library and flagged, never dropped)
| Field | Records | Global IDs |
|---|---|---|
| Arabic text | ${m.arabic.length} | ${list(m.arabic)} |
| Bangla translation | ${m.bangla.length} | ${list(m.bangla)} |
| Bangla transliteration | ${m.transliteration.length} | ${list(m.transliteration)} |
| English translation | ${m.english.length} | ${list(m.english)} |
| Reference | ${m.reference.length} | ${list(m.reference)} |
| Category | ${m.category.length} | ${list(m.category)} |
| Title | ${m.title.length} | ${list(m.title)} |
| Chapter (blank in source) | ${m.chapter} | see below |
| Tags (blank in source) | ${m.tags} | not an error: tags are optional |

## Other findings
- The English field holds no English text (it repeats the Bangla title) in ${n.englishFieldHoldsNoEnglish.length} records: ${list(n.englishFieldHoldsNoEnglish)}. They are kept as supplied and the app does not show that field as an English translation.
- Arabic text with no vowel marks at all: ${list(n.arabicWithoutAnyTashkeel)}.
- An invisible byte order mark (U+FEFF) was removed from the Arabic of ${n.byteOrderMarkRemovedFromArabic.length} records (${list(n.byteOrderMarkRemovedFromArabic)}). No visible character was changed.
- ${n.groupsOfEntriesSharingIdenticalArabic} groups of entries share identical Arabic text (the same dua listed in several places). All are kept.
- The source has no structured repetition-count field, so none is shown and none is passed to Tasbih.
- Chapter: the source leaves \`chapter\` blank on ${c.sourceChapterBlank} records. It writes a chapter on the first record of a run only, so ${c.chapterTakenFromPreviousRecord} of them take the chapter of the record directly before them in the same category for browsing. The source's own \`chapter\` is kept unchanged beside it.

## Categories
| ID | Name | English | Declared | Imported |
|---|---|---|---|---|
${r.categories.map(x=>`| ${x.id} | ${x.name} | ${x.nameEn} | ${x.declared} | ${x.imported} |`).join('\n')}
`}

const isMain=process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href;
if(isMain){
 const arg=k=>{const i=process.argv.indexOf(k);return i>0?process.argv[i+1]:undefined};
 const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
 const url=arg('--url');let text;
 if(url){const res=await fetch(url);if(!res.ok)throw new Error('download failed: '+res.status);text=await res.text()}
 else text=readFileSync(resolve(root,arg('--src')??'data/source/deenone_all_duas.json'),'utf8');
 const sha256=createHash('sha256').update(text).digest('hex');
 const date=arg('--date')??new Date().toISOString().slice(0,10);
 const{data,report}=buildDhikr(JSON.parse(text),{date,sourceUrl:url??'https://raw.githubusercontent.com/riadmonir/dua-api/main/deenone_all_duas.json',sha256});
 mkdirSync(resolve(root,'docs'),{recursive:true});
 writeFileSync(resolve(root,'data/deenone-duas.json'),stringify(data));
 writeFileSync(resolve(root,'data/deenone-import-report.json'),JSON.stringify(report,null,1)+'\n');
 writeFileSync(resolve(root,'docs/DHIKR_IMPORT_REPORT.md'),reportMarkdown(report));
 console.log(`imported ${data.entries.length} of ${report.counts.recordsInSource} records in ${data.categories.length} categories`);
}
