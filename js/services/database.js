import{THEMES,STYLES,LANGS,PALETTES}from'../config.js';
/* Append new steps only; never edit or remove an earlier one. */
const MIGRATIONS=[db=>db.createObjectStore('settings'),
 db=>{const s=db.createObjectStore('prayers',{keyPath:'id'});for(const k of['date','prayer','status','fulfillmentType'])s.createIndex(k,k)},
 /* 0.7.0: Quran playback state ('last', 'dl:N') and downloaded audio blobs. Never part of backups. */
 db=>{db.createObjectStore('quran');db.createObjectStore('audio')}];
export const STORE_NAMES=['settings','prayers','quran','audio'];
export const SCHEMA_VERSION=MIGRATIONS.length;
const open=()=>new Promise((res,rej)=>{setTimeout(()=>rej(new Error('timeout')),6000);const r=indexedDB.open('muwazib',SCHEMA_VERSION);
 r.onupgradeneeded=e=>MIGRATIONS.slice(e.oldVersion).forEach(m=>m(r.result,r.transaction));
 r.onsuccess=()=>{r.result.onversionchange=()=>r.result.close();res(r.result)};
 r.onerror=()=>rej(r.error);r.onblocked=()=>rej(new Error('blocked'))});
const clean=s=>{const o={};if(THEMES.includes(s?.theme))o.theme=s.theme;if(STYLES.includes(s?.style))o.style=s.style;if(LANGS.includes(s?.language))o.language=s.language;if(PALETTES.includes(s?.palette))o.palette=s.palette;if(typeof s?.calm==='boolean')o.calm=s.calm;return o};
async function run(mode,work){const db=await open();try{return await new Promise((res,rej)=>{let out;const t=db.transaction(['settings','prayers'],mode);
 t.oncomplete=()=>res(out);t.onabort=()=>rej(t.error);try{out=work(t.objectStore('settings'),t.objectStore('prayers'))}catch(e){t.abort();rej(e)}})}finally{db.close()}}
export async function readAll(){const r=await run('readonly',(s,p)=>({theme:s.get('theme'),style:s.get('style'),language:s.get('language'),palette:s.get('palette'),calm:s.get('calm'),previous:s.get('previous'),records:p.getAll()}));
 const prev=r.previous.result;
 return{settings:clean({theme:r.theme.result,style:r.style.result,language:r.language.result,palette:r.palette.result,calm:r.calm.result}),records:r.records.result,previous:prev?{...clean(prev),records:prev.records??null,...(prev.tasbih?{tasbih:prev.tasbih}:{}),...(prev.knowledge?{knowledge:prev.knowledge}:{}),...(prev.userData?{userData:prev.userData}:{}),...(Array.isArray(prev.userDataAbsent)?{userDataAbsent:prev.userDataAbsent}:{})}:null}}
export const writeSettings=values=>run('readwrite',s=>{for(const[k,v]of Object.entries(values))s.put(v,k)});
export const writePrayer=(id,change)=>run('readwrite',(s,p)=>{const g=p.get(id);g.onsuccess=()=>p.put(change(g.result))});
/* Settings, undo copy and records change together or not at all. records:null keeps them. */
export const restore=(settings,records,previous)=>run('readwrite',(s,p)=>{for(const[k,v]of Object.entries(settings))s.put(v,k);s.put(previous,'previous');
 if(records){p.clear();for(const r of records)p.put(r)}});
/* Generic transaction for the Quran module. work receives the stores in the order given. */
export async function tx(names,mode,work){const db=await open();try{return await new Promise((res,rej)=>{let out;const t=db.transaction(names,mode);
 t.oncomplete=()=>res(out);t.onabort=()=>rej(t.error);try{out=work(...names.map(n=>t.objectStore(n)))}catch(e){t.abort();rej(e)}})}finally{db.close()}}
