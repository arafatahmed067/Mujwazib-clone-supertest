import{readKey,putKey}from'../services/quran-store.js';
import{SOURCE,chapterUrl,validateChapter}from'./source.js';
import{recordApiError,clearApiError}from'../services/health.js';
/* Keys live in the existing 'quran' store under read:surah:N (no schema change). Audio keys are untouched.
   Only a fully validated Surah is ever written. Failed or invalid responses are never saved.
   0.20.2: Optional SHA-256 Arabic text integrity check against data/quran-integrity.json.
   If the manifest is missing or still a placeholder, logs a warning and continues reading normally. */
const key=n=>`read:surah:${n}`;
let integrityPromise=null;
async function loadIntegrityManifest(){
  if(integrityPromise)return integrityPromise;
  integrityPromise=(async()=>{
    try{
      if(typeof fetch!=='function')return null;
      const r=await fetch('data/quran-integrity.json',{cache:'default'});
      if(!r.ok)throw new Error('HTTP '+r.status);
      const j=await r.json();
      if(!j||j.version!==SOURCE.version||!j.hashes||typeof j.hashes!=='object')return null;
      if(j._status==='placeholder'||Object.keys(j.hashes).length===0){
        console.warn('[quran] Integrity manifest has no hashes yet; run scripts/build-quran-integrity.mjs to enable SHA-256 checks.');
        return null;
      }
      return j;
    }catch(e){
      console.warn('[quran] Integrity manifest unavailable, proceeding without SHA-256 check:',e?.message||e);
      return null;
    }
  })();
  return integrityPromise;
}
export async function verifyArabicIntegrity(verses,n,manifest){
  const expected=manifest?.hashes?.[String(n)];
  if(!expected||typeof crypto==='undefined'||!crypto.subtle?.digest)return true;
  const payload=verses.map(v=>v.arabic).join('\n');
  const buf=new TextEncoder().encode(payload);
  const digest=await crypto.subtle.digest('SHA-256',buf);
  const hex=[...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,'0')).join('');
  if(hex!==expected)throw new Error('invalid: integrity mismatch for surah '+n);
  return true;
}

async function fetchVerifiedSurah(n,signal){
 const res=await fetch(chapterUrl(n),{signal,cache:'force-cache'});
 if(!res.ok){recordApiError('quran-json','http_'+res.status);throw new Error('network: HTTP '+res.status);}
 const verses=validateChapter(await res.json(),n);
 const manifest=await loadIntegrityManifest();
 await verifyArabicIntegrity(verses,n,manifest);
 clearApiError('quran-json');
 return verses;
}
export async function loadSurah(n,signal){
 const cached=await readKey(key(n)).catch(()=>null);
 if(cached&&cached.version===SOURCE.version&&Array.isArray(cached.verses)&&cached.verses.length)return cached.verses;
 const verses=await fetchVerifiedSurah(n,signal);
 /* A full IndexedDB or quota failure must not hide text the reader can already see. */
 await putKey(key(n),{version:SOURCE.version,translation:SOURCE.translation,verses,savedAt:Date.now()}).catch(()=>{});
 return verses;
}
/** Strict save for bulk offline download: throws on IndexedDB/QuotaExceededError so caller stops and informs user. */
export async function saveSurahStrict(n,signal){
 const cached=await readKey(key(n)).catch(()=>null);
 if(cached&&cached.version===SOURCE.version&&Array.isArray(cached.verses)&&cached.verses.length)return cached.verses;
 const verses=await fetchVerifiedSurah(n,signal);
 await putKey(key(n),{version:SOURCE.version,translation:SOURCE.translation,verses,savedAt:Date.now()});
 return verses;
}
