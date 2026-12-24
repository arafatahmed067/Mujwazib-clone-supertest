import{urlFor,bitrateFor,cat,cdnFetch}from'./catalogue.js';
import{saveAudio,removeAudio,readQuran}from'../services/quran-store.js';
/* Keys are 'edition:surah'. Pre-0.8 downloads keep their numeric key and are never reassigned to a reciter. */
export const dl={done:new Map(),active:new Map(),failed:new Map()};
const subs=new Set();export const onDownloads=f=>{subs.add(f);return()=>subs.delete(f)};
const emit=k=>subs.forEach(f=>f(k));
export const keyOf=(n,ed)=>`${ed}:${n}`;
export const storeKey=d=>d.edition?keyOf(d.surah,d.edition):d.surah;
export async function loadDownloads(){const r=await readQuran();dl.done=new Map(r.downloads.map(d=>[String(storeKey(d)),d]));return r.last}
export const isDone=(n,ed)=>dl.done.has(keyOf(n,ed));
export const bytesUsed=()=>[...dl.done.values()].reduce((a,d)=>a+(Number(d.size)||0),0);
export async function download(n,ed){const k=keyOf(n,ed),url=urlFor(n,ed);if(!url||dl.active.has(k)||dl.done.has(k))return;
 const controller=new AbortController(),entry={received:0,total:0,controller};dl.failed.delete(k);dl.active.set(k,entry);emit('state');
 try{navigator.storage?.persist?.().catch(()=>{});
  const res=await cdnFetch(url,{mode:'cors',credentials:'omit',cache:'no-store',signal:controller.signal});
  if(!res.ok||/html|json/.test(res.headers.get('content-type')||''))throw new Error('http');
  entry.total=Number(res.headers.get('content-length'))||0;const parts=[],reader=res.body.getReader();
  for(;;){const{done,value}=await reader.read();if(done)break;parts.push(value);entry.received+=value.length;emit('progress')}
  const blob=new Blob(parts,{type:'audio/mpeg'});if(!blob.size||entry.total&&blob.size<entry.total)throw new Error('partial');
  const meta={surah:n,edition:ed,bitrate:bitrateFor(cat.data,ed,n),size:blob.size,savedAt:new Date().toISOString(),source:url};
  await saveAudio(k,blob,meta);dl.done.set(k,meta)}
 catch(e){if(!controller.signal.aborted)dl.failed.set(k,e?.name==='QuotaExceededError'?'storageFull':'dlBlocked')}
 dl.active.delete(k);emit('state')}
export const cancel=k=>dl.active.get(k)?.controller.abort();
export async function remove(k){const d=dl.done.get(k);if(!d)return;await removeAudio(storeKey(d));dl.done.delete(k);emit('state')}
