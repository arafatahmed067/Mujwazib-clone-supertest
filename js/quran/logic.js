export const pad3=n=>String(n).padStart(3,'0');

/* Folds case, spacing, punctuation, Arabic vowel marks and letter variants, and Arabic/Bangla digits. */
export const fold=v=>String(v??'').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f\u064b-\u065f\u0670\u06d6-\u06ed\u0640]/g,'').replace(/[\u0671\u0623\u0625\u0622]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/[\u0660-\u0669\u09e6-\u09ef]/g,d=>d.charCodeAt(0)-(d<'\u0700'?0x660:0x9e6)).replace(/[^a-z0-9\u0621-\u064a\u0980-\u09ff]/g,'');
/* Spellings vary: drop doubled letters and a final h, so "Baqara", "Yaseen" and "Fatiha" match. */
const loose=v=>v.replace(/ee/g,'i').replace(/oo/g,'u').replace(/([a-z])\1+/g,'$1').replace(/h$/,'');
export function searchSurahs(list,query=''){if(!String(query).trim())return list;const k=fold(query);
 if(!k)return[];if(/^\d+$/.test(k))return list.filter(s=>s.n===Number(k));
 const l=loose(k);return list.filter(s=>[s.tr,s.en,s.ar].some(x=>{const f=fold(x);return f.includes(k)||loose(f).includes(l)}))}

/* Canonical order: previous or next Surah number, or null at either end. */
export const neighbour=(n,dir)=>{const m=n+dir;return m>=1&&m<=114?m:null};

/* Where to resume. Very early or nearly finished positions start from the beginning. */
export function resumePoint(pos,duration){if(!Number.isFinite(pos)||pos<5)return 0;if(duration>0&&pos>=duration-5)return 0;return pos}

export function formatTime(sec){if(!Number.isFinite(sec)||sec<0)sec=0;const s=Math.floor(sec),h=Math.floor(s/3600),m=Math.floor(s%3600/60),r=s%60;
 const p=v=>String(v).padStart(2,'0');return h?`${h}:${p(m)}:${p(r)}`:`${m}:${p(r)}`}

export const percent=(pos,dur)=>dur>0&&Number.isFinite(pos)?Math.min(100,Math.max(0,pos/dur*100)):0;
