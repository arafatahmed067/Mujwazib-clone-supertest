/* Hadith reading progress, daily goal and streaks. Pure functions over the knowledge record (services/knowledge.js).
   Days are local YYYY-MM-DD strings. Day arithmetic goes through tracker.addDays (calendar based, not millisecond based),
   so daylight-saving and timezone changes cannot shift a day.
   Policy:
   - A Hadith counts toward the day it was first ever marked read (hadithCounted). Unmarking never removes that count.
   - Re-reading, or marking it read again on the same or a later day, never adds a second count.
   - A day qualifies when it has DAILY_GOAL counted Hadith. Missing a qualifying day breaks the current streak.
   - Today is not yet complete while the day is still open, so the current streak counts from yesterday in that case. */
import{addDays}from'./tracker.js';
export const DAILY_GOAL=5;
const isDay=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s);

/* Counted Hadith per local day, from the permanent record. */
export function countsByDay(k){const m=new Map();for(const d of Object.values(k?.hadithCounted??{})){if(isDay(d))m.set(d,(m.get(d)??0)+1)}return m}
export const dailyCount=(k,day)=>countsByDay(k).get(day)??0;

/* Totals for the screen. `ids` is the list of Hadith in the valid, loaded collection; nothing is hardcoded. */
export function progress(k,today,ids){
 const set=new Set(ids),total=set.size;
 const read=Object.keys(k?.hadithRead??{}).filter(h=>set.has(h)).length;
 const todayCount=dailyCount(k,today);
 return{total,read,unread:total-read,percent:total?Math.floor(read*100/total):0,todayCount,goal:DAILY_GOAL,doneToday:todayCount>=DAILY_GOAL,left:Math.max(0,DAILY_GOAL-todayCount)}}

/* Current and longest streak of qualifying days. Days after `today` are ignored. */
export function streaks(k,today){
 const days=countsByDay(k),ok=d=>(days.get(d)??0)>=DAILY_GOAL;
 let d=ok(today)?today:addDays(today,-1),current=0;
 while(ok(d)){current++;d=addDays(d,-1)}
 const qualifying=[...days.keys()].filter(x=>x<=today&&ok(x)).sort();
 let longest=0,run=0,prev=null;
 for(const x of qualifying){run=prev&&addDays(prev,1)===x?run+1:1;longest=Math.max(longest,run);prev=x}
 return{current,longest}}

/* The last n days, oldest first, for the weekly bar view. */
export function recent(k,today,n=7){const days=countsByDay(k),out=[];
 for(let i=n-1;i>=0;i--){const d=addDays(today,-i);out.push({day:d,count:days.get(d)??0})}return out}

/* The next unread Hadith in list order after `after` (wraps around), or null when everything is read. */
export function nextUnread(k,ids,after=null){
 const read=k?.hadithRead??{};if(!ids.some(h=>!read[h]))return null;
 const start=after?ids.indexOf(after):-1;
 for(let j=1;j<=ids.length;j++){const h=ids[(start+j+ids.length)%ids.length];if(!read[h])return h}
 return null}

/* 0.14.0: the main Hadith list shows unread Hadith only; read ones live in the Read section.
   entries keep the collection order. Read Hadith are listed with the most recently read first (same day: collection order).
   Nothing is stored here: read state still lives in knowledge.hadithRead, so existing progress is untouched. */
export function splitByRead(k,entries){
 const read=k?.hadithRead??{},unread=[],done=[];
 entries.forEach((h,i)=>{if(read[h.id])done.push({h,i,d:read[h.id]});else unread.push(h)});
 done.sort((a,b)=>b.d.localeCompare(a.d)||a.i-b.i);
 return{unread,read:done.map(x=>x.h)}}
