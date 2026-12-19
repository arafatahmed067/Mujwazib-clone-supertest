import{readKey,putKey}from'../services/quran-store.js';
import{SOURCE,chapterUrl,validateChapter}from'./source.js';
/* Keys live in the existing 'quran' store under read:surah:N (no schema change). Audio keys are untouched.
   Only a fully validated Surah is ever written. Failed or invalid responses are never saved. */
const key=n=>`read:surah:${n}`;

export async function loadSurah(n,signal){
 const cached=await readKey(key(n)).catch(()=>null);
 if(cached&&cached.version===SOURCE.version&&Array.isArray(cached.verses)&&cached.verses.length)return cached.verses;
 const res=await fetch(chapterUrl(n),{signal,cache:'force-cache'});
 if(!res.ok)throw new Error('network: HTTP '+res.status);
 const verses=validateChapter(await res.json(),n);
 /* A full IndexedDB or quota failure must not hide text the reader can already see. */
 await putKey(key(n),{version:SOURCE.version,translation:SOURCE.translation,verses,savedAt:Date.now()}).catch(()=>{});
 return verses;
}
