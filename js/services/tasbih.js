export const BUILTIN=[['subhan','SubhanAllah','সুবহানাল্লাহ','Glory be to Allah','আল্লাহ পবিত্র'],['hamd','Alhamdulillah','আলহামদুলিল্লাহ','All praise is due to Allah','সমস্ত প্রশংসা আল্লাহর'],['akbar','Allahu Akbar','আল্লাহু আকবার','Allah is the Greatest','আল্লাহ সবচেয়ে মহান'],['istighfar','Astaghfirullah','আস্তাগফিরুল্লাহ','I seek forgiveness from Allah.','আমি আল্লাহর কাছে ক্ষমা চাই'],['tahlil','La ilaha illallah','লা ইলাহা ইল্লাল্লাহ','There is no deity worthy of worship except Allah','আল্লাহ ছাড়া কোনো উপাস্য নেই']];
const blank=()=>({v:1,at:'subhan',custom:[],active:{},history:[],targets:{},base:{days:{},total:0},cycle:33,vib:true});
/* Converts the 0.10.0 `play` record. The old record is only read, never changed. */
export function migrate(p){const d=blank();if(!p)return d;const list=p.list??[],log=p.log??[];let known=0;
 for(const c of list){const id='c'+c.id;d.custom.push({id,name:c.name||'My Dhikr',meaning:''});if(c.target)d.targets[id]=c.target;if(c.n){d.active[id]={legacy:c.n,events:[],started:null};known+=c.n}}
 log.forEach((x,i)=>{known+=x.n;d.history.push({id:'old'+i,dhikr:'',name:x.name||'My Dhikr',total:x.n,cycle:null,target:null,reached:!!x.done,started:null,ended:null,date:x.date,days:{}})});
 d.base={days:{...p.days},total:Math.max(0,(p.total??0)-known)};return d}
export const total=s=>s?(s.legacy??0)+s.events.reduce((a,e)=>a+e[1],0):0;
export function add(d,day,now){const s=d.active[d.at]??={legacy:0,events:[],started:now},last=s.events.at(-1);if(last?.[0]===day)last[1]++;else s.events.push([day,1])}
export function undo(d){const s=d.active[d.at];if(!total(s))return;const last=s.events.at(-1);if(!last)s.legacy--;else if(!--last[1])s.events.pop();if(!total(s))delete d.active[d.at]}
export function reset(d){const s=d.active[d.at];if(s)d.base.total+=s.legacy??0;delete d.active[d.at]}
export function end(d,name,day,now,id=d.at){const s=d.active[id],n=total(s);if(!n)return;const target=d.targets[id]??0,days={};for(const[k,v]of s.events)days[k]=(days[k]??0)+v;
 d.history.unshift({id:'s'+now+'-'+d.history.length,dhikr:id,name,total:n,cycle:d.cycle,target,reached:target>0&&n>=target,started:s.started,ended:now,date:day,days});delete d.active[id]}
export const cycles=(n,size)=>size?{done:Math.floor(n/size),part:n%size,left:size-n%size,full:n>0&&n%size===0}:null;
export function stats(d,day){let today=d.base.days[day]??0,all=d.base.total;
 for(const h of d.history){all+=h.total;today+=h.days[day]??0}
 for(const s of Object.values(d.active)){all+=total(s);for(const[k,v]of s.events)if(k===day)today+=v}return{today,all,sessions:d.history.length}}
/* Base pulse in ms. Starting value for supported Android devices; not a hardware intensity. */
export const PULSE=50;
export function buzz(d,nav,ms=PULSE){const n=total(d.active[d.at]);if(!d.vib||!n||typeof nav?.vibrate!=='function')return;nav.vibrate(n===d.targets[d.at]?[ms,60,ms*2]:d.cycle&&n%d.cycle===0?[ms,50,ms]:ms)}
const int=n=>Number.isSafeInteger(n)&&n>=0,id=s=>typeof s==='string'&&/^[\w-]+$/.test(s),day=s=>/^\d{4}-\d\d-\d\d$/.test(s),str=s=>typeof s==='string'&&s.length<500,obj=o=>!!o&&typeof o==='object'&&!Array.isArray(o),uniq=a=>new Set(a).size===a.length,dayMap=o=>obj(o)&&Object.entries(o).every(([k,v])=>day(k)&&int(v)),time=x=>x===null||int(x);
export const valid=d=>{try{return d.v===1&&id(d.at)&&int(d.cycle)&&typeof d.vib==='boolean'&&int(d.base.total)&&dayMap(d.base.days)&&obj(d.targets)&&Object.values(d.targets).every(int)
 &&d.custom.every(c=>id(c.id)&&str(c.name)&&str(c.meaning)&&!BUILTIN.some(b=>b[0]===c.id))&&uniq(d.custom.map(c=>c.id))
 &&obj(d.active)&&Object.entries(d.active).every(([k,s])=>id(k)&&int(s.legacy??0)&&time(s.started)&&s.events.every(e=>day(e[0])&&int(e[1])))
 &&d.history.every(h=>id(h.id)&&str(h.name)&&int(h.total)&&(h.cycle===null||int(h.cycle))&&(h.target===null||int(h.target))&&time(h.started)&&time(h.ended)&&day(h.date)&&dayMap(h.days))&&uniq(d.history.map(h=>h.id))}catch{return false}};

/* 0.23.0: Pure helper — counts repetitions of one chosen dhikr on a local YYYY-MM-DD day (active events + history days). Existing functions untouched. */
export function dhikrCountOnDay(record,dhikrId,targetDay){if(!record||typeof record!=='object'||!dhikrId||!targetDay)return 0;let sum=0;const act=record.active?.[dhikrId];if(act&&Array.isArray(act.events)){for(const e of act.events){if(e&&e[0]===targetDay&&Number.isFinite(Number(e[1]))&&Number(e[1])>0)sum+=Number(e[1]);}}if(Array.isArray(record.history)){for(const h of record.history){if(h&&h.dhikr===dhikrId&&h.days&&typeof h.days==='object'){const v=Number(h.days[targetDay]||0);if(Number.isFinite(v)&&v>0)sum+=v;}}}return sum;}

/* 0.25.0: Pure helper — sums ALL dhikr repetitions on a local YYYY-MM-DD day (base.days + history[*].days + active[*].events). Never throws. */
export function tasbihTotalOnDay(record,day){if(!record||typeof record!=='object'||typeof day!=='string'||!/^\d{4}-\d\d-\d\d$/.test(day))return 0;let sum=0;const addPos=v=>{const n=Number(v);if(Number.isFinite(n)&&n>0)sum+=n;};if(record.base&&record.base.days&&typeof record.base.days==='object')addPos(record.base.days[day]);if(Array.isArray(record.history)){for(const h of record.history){if(h&&h.days&&typeof h.days==='object')addPos(h.days[day]);}}if(record.active&&typeof record.active==='object'){for(const s of Object.values(record.active)){if(s&&Array.isArray(s.events)){for(const e of s.events){if(e&&e[0]===day)addPos(e[1]);}}}}return sum;}