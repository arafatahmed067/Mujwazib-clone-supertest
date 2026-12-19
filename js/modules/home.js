import{planned,VERSION}from'../config.js';import{iso,addDays,toDate,summarize,PRAYERS}from'../services/tracker.js';
import{five,num}from'./salah.js';
import{icon,mark}from'./icons.js';
export const areaList=t=>`<ul class="areas">${planned().filter(p=>p!=='salah').map(p=>`<li><a href="#${p}"><i>${icon(p)}</i><b>${t(p)}</b><small>${t('d_'+p)}</small><em>${t(['salah','worship','quran','dhikr','knowledge','activities'].includes(p)?'open':'planned')}</em></a></li>`).join('')}</ul>`;
export const HEAT_WEEKS=6;
/* 0.14.0 Home calendar: HEAT_WEEKS whole weeks, Saturday first like the Salah calendar, so every column is one weekday.
   Square cells, a weekday header, the month named on its first day, today ringed, days still to come dimmed.
   Colours come from the same prayer records as before (level = prayers fulfilled that day). Each day opens in Salah. */
export function heatDays(today,weeks=HEAT_WEEKS){const lead=(toDate(today).getDay()+1)%7,start=addDays(today,-lead-(weeks-1)*7);
 return Array.from({length:weeks*7},(_,i)=>{const d=addDays(start,i);return{d,future:d>today}})}
function heat(ctx,sum,today){const{t,lang}=ctx,days=heatDays(today),loc=lang==='bn'?'bn-BD':'en-GB',f=(d,o)=>new Intl.DateTimeFormat(loc,o).format(toDate(d));
 const cells=days.map(({d,future},i)=>{const n=sum.level(d),first=i===0||d.endsWith('-01'),day=toDate(d).getDate(),
  label=`${f(d,{weekday:'long',day:'numeric',month:'long'})}: ${num(lang,n)}/${num(lang,PRAYERS.length)} ${t('done')}`;
  return`<button class="hc l${n}${d===today?' now':''}${future?' fut':''}" data-day="${d}" aria-label="${label}" title="${label}"${future?' disabled':''}${d===today?' aria-current="date"':''}>${first?`<small class="hm" aria-hidden="true">${f(d,{month:'short'})}</small>`:''}<span aria-hidden="true">${num(lang,day)}</span>${n===PRAYERS.length?'<i aria-hidden="true">✓</i>':''}</button>`}).join('');
 return`<figure class="heat" aria-label="${t('recent')}"><figcaption><b>${t('recent')}</b><span>${f(days[0].d,{day:'numeric',month:'short'})} – ${f(today,{day:'numeric',month:'short'})}</span></figcaption>
<div class="heat-days" aria-hidden="true">${t('week').split(' ').map(w=>`<em>${w}</em>`).join('')}</div><div class="heat-grid">${cells}</div>
<div class="heat-legend" aria-hidden="true"><span>${t('heatLess')}</span>${[0,1,2,3,4,5].map(i=>`<i class="hc l${i}"></i>`).join('')}<span>${t('heatMore')}</span></div><p class="heat-hint">${t('heatHint')}</p></figure>`}
export const home=ctx=>{const{t,lang,records,state}=ctx,today=iso(new Date()),sum=summarize(records,today);const now=new Date(),date=new Intl.DateTimeFormat(lang==='bn'?'bn-BD':'en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(now);
return`<header class="hero"><div class="intro"><p class="date">${date}</p><h1>${t('welcome')}</h1><p>${t('support')}</p><span class="crescent" aria-hidden="true"></span></div>
<aside class="reminder"><h2>${t('reminder')}</h2><p>${t('r')[now.getDate()%3]}</p></aside></header>
<section class="progress" data-heat="${state.palette}"><div><h2>${t('todayTitle')} <strong>${num(lang,sum.level(today))}/${num(lang,5)}</strong></h2>${five(ctx,sum,today)}<p class="streak"><b>${num(lang,sum.current)}</b> ${t('streak')}</p><a class="back primary" href="#salah">${t('record')}</a></div>${heat(ctx,sum,today)}</section>
<section><h2>${t('areas')}</h2>${areaList(t)}</section>
<footer>${mark}<span>MUWAZIB ${VERSION}. ${t('privacy')}</span></footer>`};
