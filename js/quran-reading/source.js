import{surah}from'../quran/surahs.js';
/* Reading source. quran-json is pinned to an exact npm version and served by jsDelivr.
   Its bn chapter file holds Uthmani Arabic text plus the Bangla translation (Muhiuddin Khan, via tanzil.net).
   Licence: CC-BY-SA 4.0. Never switch to @latest: a pinned version keeps the cached text stable. */
export const SOURCE={
 provider:'quran-json',
 version:'3.1.2',
 base:'https://cdn.jsdelivr.net/npm/quran-json@3.1.2/dist/chapters/',
 translation:'bn.bengali',
 translator:'Muhiuddin Khan',
 licence:'CC-BY-SA 4.0'
};
const ARABIC=/[\u0600-\u06FF]/;
const BENGALI=/[\u0980-\u09FF]/;

export const chapterUrl=n=>`${SOURCE.base}bn/${n}.json`;

/* Throws Error('invalid: ...') for any mismatch. Nothing partial is returned:
   a Surah is either fully verified or not shown at all. */
export function validateChapter(json,n){
 const meta=surah(n);
 const bad=why=>{throw new Error('invalid: '+why)};
 if(!json||typeof json!=='object')bad('not an object');
 if(json.id!==n)bad('surah id '+json.id+' != '+n);
 if(!Array.isArray(json.verses))bad('no verses array');
 if(json.verses.length!==meta.ayahs)bad('ayah count '+json.verses.length+' != '+meta.ayahs);
 if(json.total_verses!==undefined&&json.total_verses!==meta.ayahs)bad('total_verses mismatch');
 return json.verses.map((v,i)=>{
  const ayah=i+1;
  if(!v||v.id!==ayah)bad('ayah sequence at '+ayah);
  if(typeof v.text!=='string'||!ARABIC.test(v.text))bad('arabic missing at '+n+':'+ayah);
  if(typeof v.translation!=='string'||!BENGALI.test(v.translation))bad('bangla missing at '+n+':'+ayah);
  return{surah:n,ayah,arabic:v.text,bangla:v.translation};
 });
}
