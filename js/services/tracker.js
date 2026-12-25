export const PRAYERS=['fajr','dhuhr','asr','maghrib','isha'];
export const ACTIONS=['on_time','qada','missed','pending'];
const p2=n=>String(n).padStart(2,'0');
export const iso=d=>`${d.getFullYear()}-${p2(d.getMonth()+1)}-${p2(d.getDate())}`;
export const localIso=(d=new Date())=>iso(d);
export const toDate=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
export const addDays=(s,n)=>{const d=toDate(s);d.setDate(d.getDate()+n);return iso(d)};
export const isDate=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&iso(toDate(s))===s;
const stamp=v=>v===null||(typeof v==='string'&&!isNaN(Date.parse(v)));
export function validRecord(r){if(!r||!isDate(r.date)||!PRAYERS.includes(r.prayer)||r.id!==`${r.date}:${r.prayer}`)return false;
 const done=r.status==='fulfilled';if(!['pending','fulfilled','missed'].includes(r.status))return false;
 if(done?!['on_time','qada'].includes(r.fulfillmentType):r.fulfillmentType!==null)return false;
 const at=v=>v!==null&&stamp(v);
 if(!at(r.createdAt)||!at(r.updatedAt)||(done?!at(r.fulfilledAt):r.fulfilledAt!==null))return false;
 return r.fulfillmentType==='qada'?at(r.qadaPerformedAt):r.qadaPerformedAt===null}
export function apply(old,date,prayer,action,now=new Date()){
 if(!isDate(date)||date>iso(now)||!PRAYERS.includes(prayer)||!ACTIONS.includes(action))throw new Error('badData');
 const at=now.toISOString(),done=action==='on_time'||action==='qada';
 return{id:`${date}:${prayer}`,date,prayer,status:done?'fulfilled':action,fulfillmentType:done?action:null,fulfilledAt:done?at:null,qadaPerformedAt:action==='qada'?at:null,createdAt:old?.createdAt??at,updatedAt:at}}
export function summarize(records,today=iso(new Date())){
 const byId=new Map(),count=new Map(),onTimeMap=new Map(),qadaMap=new Map(),missedMap=new Map();
 let start=null,total=0,onTimeTotal=0,qadaTotal=0;
 for(const r of records){
  if(!validRecord(r)||r.date>today||byId.has(r.id))continue;
  byId.set(r.id,r);
  if(!start||r.date<start)start=r.date;
  if(r.status==='fulfilled'){
   count.set(r.date,(count.get(r.date)??0)+1);
   total++;
   if(r.fulfillmentType==='qada'){qadaMap.set(r.date,(qadaMap.get(r.date)??0)+1);qadaTotal++;}
   else{onTimeMap.set(r.date,(onTimeMap.get(r.date)??0)+1);onTimeTotal++;}
  }else if(r.status==='missed'){
   missedMap.set(r.date,(missedMap.get(r.date)??0)+1);
  }
 }
 let longest=0,run=0,onTimeRun=0,onTimeLongest=0,full=0,partial=0,elapsed=0,done=0,unrecorded=0,missed=0;
 /* Only an explicit "missed" record is outstanding. No record means unrecorded. */
 const outstanding=[...byId.values()].filter(r=>r.status==='missed').sort((a,b)=>b.date.localeCompare(a.date)||PRAYERS.indexOf(a.prayer)-PRAYERS.indexOf(b.prayer));
 for(let d=start;d&&d<=today;d=addDays(d,1)){
  const n=count.get(d)??0,ot=onTimeMap.get(d)??0;
  if(n===5){full++;longest=Math.max(longest,++run)}else{if(n)partial++;if(d<today)run=0}
  if(ot===5){onTimeLongest=Math.max(onTimeLongest,++onTimeRun)}else if(d<today)onTimeRun=0;
  if(d<today){elapsed++;done+=n;for(const p of PRAYERS){const st=byId.get(`${d}:${p}`)?.status;if(st==='missed')missed++;else if(st!=='fulfilled')unrecorded++}}
 }
 const quality=d=>{const ot=onTimeMap.get(d)??0,q=qadaMap.get(d)??0;if(!ot&&!q)return 0;return Math.min(100,ot*20+q*12)};
 return{byId,level:d=>count.get(d)??0,onTimeCount:d=>onTimeMap.get(d)??0,qadaCount:d=>qadaMap.get(d)??0,missedCount:d=>missedMap.get(d)??0,quality,start,outstanding,unrecorded,current:run,longest,onTimeStreak:onTimeRun,onTimeLongest,onTimeTotal,qadaTotal,full,partial,total,percent:done+missed?Math.floor(done*100/(done+missed)):null}
}
