/* Pure helpers for the tutorial section. No DOM, so they are unit tested. */
const ID=/^[\w-]{11}$/;
export const SECTIONS=['salah','quran'];
const candidate=s=>ID.test(s)?s:null;
/* Accepts an 11-character ID, youtube.com/watch?v=, youtu.be/, /embed/ and /shorts/ links. Anything else gives null. */
export function videoId(v){if(typeof v!=='string')return null;const s=v.trim();if(!s)return null;if(ID.test(s))return s;
 try{const u=new URL(s);const host=u.hostname.replace(/^www\./,'').replace(/^m\./,'');
  if(host==='youtu.be')return candidate(u.pathname.slice(1).split('/')[0]);
  if(host==='youtube.com'||host==='youtube-nocookie.com'){const q=u.searchParams.get('v');if(q)return candidate(q);
   const m=u.pathname.match(/^\/(?:embed|shorts)\/([\w-]{11})(?:\/|$)/);if(m)return m[1]}}catch{}
 return null}
const LANGS=['en','bn','ar'];
/* Valid videos of one section, in the order they were written, with duplicates and broken entries removed. */
export function sectionVideos(cfg,section){if(!SECTIONS.includes(section))return[];const seen=new Set();
 return(cfg?.[section]??[]).map(v=>({id:typeof v?.id==='string'?v.id:'',title:typeof v?.title==='string'?v.title.trim():'',titleBn:typeof v?.titleBn==='string'?v.titleBn.trim():'',
   description:typeof v?.description==='string'?v.description:'',descriptionBn:typeof v?.descriptionBn==='string'?v.descriptionBn:'',
   language:LANGS.includes(v?.language)?v.language:'en',category:typeof v?.category==='string'&&v.category.trim()?v.category.trim():'General',
   categoryBn:typeof v?.categoryBn==='string'&&v.categoryBn.trim()?v.categoryBn.trim():'',youtubeId:videoId(v?.youtube??v?.youtubeId??'')}))
  .filter(v=>/^[\w-]{1,80}$/.test(v.id)&&v.title&&v.youtubeId&&!seen.has(v.id)&&seen.add(v.id))}
export const groupByCategory=list=>{const m=new Map();for(const v of list){const k=v.category;if(!m.has(k))m.set(k,{category:k,categoryBn:v.categoryBn||k,items:[]});m.get(k).items.push(v)}return[...m.values()]};
export function neighbours(list,id){const i=list.findIndex(v=>v.id===id);return{index:i,prev:i>0?list[i-1]:null,next:i>=0&&i<list.length-1?list[i+1]:null}}
export const embedUrl=id=>`https://www.youtube-nocookie.com/embed/${id}`;
