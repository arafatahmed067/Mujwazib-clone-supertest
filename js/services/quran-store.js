import{tx}from'./database.js';
/* 'quran' store: 'last' = {surah, position, duration, updatedAt}; 'dl:N' = {surah, size, savedAt, source}.
   'audio' store: key N = {blob}. Metadata and blob are written together, or not at all. */
export async function readQuran(){
 const r=await tx(['quran'],'readonly',q=>({keys:q.getAllKeys(),values:q.getAll()}));
 const last=[];let downloads=[];
 r.keys.result.forEach((k,i)=>{const v=r.values.result[i];if(k==='last')last.push(v);else if(String(k).startsWith('dl:'))downloads.push(v)});
 return{last:last[0]??null,downloads:downloads.filter(d=>Number.isInteger(d?.surah))}}
export const saveLast=value=>tx(['quran'],'readwrite',q=>{q.put(value,'last')});
export const saveAudio=(surah,blob,meta)=>tx(['quran','audio'],'readwrite',(q,a)=>{a.put({blob},surah);q.put({surah,...meta},'dl:'+surah)});
export async function readAudioBlob(surah){const r=await tx(['audio'],'readonly',a=>a.get(surah));return r.result?.blob??null}
export const removeAudio=surah=>tx(['quran','audio'],'readwrite',(q,a)=>{a.delete(surah);q.delete('dl:'+surah)});
export async function readKey(k){return(await tx(['quran'],'readonly',q=>q.get(k))).result??null}
export const putKey=(k,v)=>tx(['quran'],'readwrite',q=>{q.put(v,k)});
