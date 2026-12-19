import{readKey,putKey}from'../services/quran-store.js';
const MANIFEST='https://cdn.islamic.network/quran/info/by-surah/info.json',CDN='https://cdn.islamic.network/quran/audio-surah';
/* data: edition -> bitrate -> 'all' | [surah numbers]. Built only from the CDN manifest. */
export const cat={data:{},state:'loading'};
const KNOWN=[[/alafasy/,'Mishary Rashid Alafasy','مشاري العفاسي'],[/do[sw]+a?ri|dossari|dosari/,'Yasser Al-Dosari','ياسر الدوسري'],[/sudai?y?s/,'Abdul Rahman Al-Sudais','عبدالرحمن السديس'],[/abdulbasit/,'Abdul Basit','عبدالباسط عبدالصمد'],[/mu.?ai?q/,'Maher Al-Muaiqly','ماهر المعيقلي'],[/gh?am[ai]di/,'Saad Al-Ghamdi','سعد الغامدي']];
export const known=id=>KNOWN.find(k=>k[0].test(id));
const NAMES=Object.fromEntries('abdulazizazzahrani:Abdulaziz Az-Zahrani,abdulbariaththubaity:Abdul Bari Ath-Thubaity,abdulbarimohammed:Abdul Bari Mohammed,abdulkareemalhazmi:Abdul Kareem Al-Hazmi,abdullahalmatrood:Abdullah Al-Matrood,abdullahawadaljuhani:Abdullah Awad Al-Juhani,abdullahbasfar:Abdullah Basfar,abdullahkhayat:Abdullah Khayat,abdullahkhulaifi:Abdullah Khulaifi,abdulmohsenalharthy:Abdul Mohsen Al-Harthy,abdulmuhsinalqasim:Abdul Muhsin Al-Qasim,abdulmunimabdulmubdi:Abdul Munim Abdul Mubdi,abdulwadoodhaneef:Abdul Wadood Haneef,abubakraldhabi:Abu Bakr Al-Dhabi,adilkalbani:Adil Al-Kalbani,ahmadalhawashy:Ahmad Al-Hawashy,ahmadalnufais:Ahmad Al-Nufais'.split(',').map(x=>x.split(':')));
export const reciterName=id=>{const k=known(id),raw=String(id||'').replace(/^ar\./,'');if(!k)return NAMES[raw]??raw.charAt(0).toUpperCase()+raw.slice(1);const s=/mujawwad/.test(id)?' (Mujawwad)':/murattal/.test(id)?' (Murattal)':'';return k[1]+s};
export function parseManifest(json){const out={},dirs=n=>(n?.contents||[]).filter(c=>c.type==='directory');
 for(const root of Array.isArray(json)?json:[])for(const br of dirs(root)){if(!/^\d+$/.test(br.name))continue;
  for(const ed of dirs(br)){if(!/^[a-z]{2}\.[\w-]+$/i.test(ed.name))continue;
   const n=[...new Set((ed.contents||[]).map(f=>Number(/^(\d+)\.mp3$/.exec(f.name)?.[1])).filter(v=>v>=1&&v<=114))];
   if(n.length)(out[ed.name]??={})[br.name]=n.length===114?'all':n}}
 return out}
export function bitrateFor(data,ed,n){return Object.keys(data[ed]||{}).filter(b=>data[ed][b]==='all'||data[ed][b].includes(n)).sort((a,b)=>Math.abs(a-128)-Math.abs(b-128))[0]??null}
export const urlFor=(n,ed,data=cat.data)=>{const b=bitrateFor(data,ed,n);return b?`${CDN}/${b}/${ed}/${n}.mp3`:null};
export const coverage=ed=>{const v=Object.values(cat.data[ed]||{});return v.includes('all')?114:new Set(v.flat()).size};
export const defaultEdition=()=>cat.data['ar.alafasy']?'ar.alafasy':Object.keys(cat.data).find(e=>coverage(e)===114)??null;
/* CDN first; on a network/CORS error or a non-OK status, use the Vercel rewrite. Callers check response.ok. */
/* Compute the app base prefix from module URL so /cdn/... works both at root (/) and under a subpath (e.g. /muwazib/). */
const APP_BASE=(()=>{try{if(typeof document!=='undefined'&&document.baseURI){const b=new URL(document.baseURI);if(b.protocol==='http:'||b.protocol==='https:')return b.pathname.replace(/\/[^/]*$/,'').replace(/\/$/,'')}const u=new URL('../../',import.meta.url);if(u.protocol==='http:'||u.protocol==='https:')return u.pathname.endsWith('/')?u.pathname.slice(0,-1):u.pathname;return''}catch{return''}})();
export const proxyFor=url=>url===MANIFEST?`${APP_BASE}/cdn/manifest.json`:url.replace(CDN,`${APP_BASE}/cdn/audio`);
export async function cdnFetch(url,options){const stopped=()=>options?.signal?.aborted;let why;
 try{const r=await fetch(url,options);if(r.ok)return r;why='HTTP '+r.status}catch(e){if(stopped())throw e;why=e.message}
 if(stopped())throw new DOMException('Aborted','AbortError');
 const proxy=proxyFor(url);console.warn(`[quran] direct CDN failed (${why}): ${url} -> trying ${proxy}`);
 let r;try{r=await fetch(proxy,options)}catch(e){if(!stopped())console.warn(`[quran] Vercel proxy failed (${e.message}): ${proxy}`);throw e}
 if(!r.ok)console.warn(`[quran] Vercel proxy failed (HTTP ${r.status}): ${proxy}${r.status===404?' - check that vercel.json is in the deployed root':''}`);
 return r}
export const readJson=text=>{try{return JSON.parse(text)}catch{return JSON.parse(text.replace(/,(\s*[\]}])/g,'$1'))}};
async function fetchCatalogue(){const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),90000);
 try{const r=await cdnFetch(MANIFEST,{signal:ctl.signal});if(!r.ok)throw Object.assign(new Error('HTTP '+r.status),{code:'catServer'});
  const text=await r.text();let data;try{data=parseManifest(readJson(text))}catch(e){throw Object.assign(e,{code:'catData'})}
  if(!Object.keys(data).some(ed=>Object.values(data[ed]).includes('all')))throw Object.assign(new Error('no complete reciter'),{code:'catData'});
  return data}finally{clearTimeout(timer)}}
let busy=null;
/* Cached copy first; refreshed after a week. Two tries, one load at a time. */
export function loadCatalogue(onChange,force){return busy??=(async()=>{
 const c=await readKey('catalogue').catch(()=>null);
 if(c?.data){cat.data=c.data;cat.state='ready';onChange();if(!force&&Date.now()-c.at<6048e5)return}else{cat.state='loading';onChange()}
 for(let i=0;i<2;i++)try{cat.data=await fetchCatalogue();cat.state='ready';await putKey('catalogue',{data:cat.data,at:Date.now()}).catch(()=>{});break}
  catch(e){console.warn('Reciter catalogue:',e.code||'catNet',e);if(cat.state!=='ready'&&i){cat.state='error';cat.error=e.code||'catNet'}}
 onChange()})().finally(()=>busy=null)}
