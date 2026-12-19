import{PRAYERS,iso,toDate,addDays,summarize}from'../services/tracker.js';
import{PALETTES}from'../config.js';
const fmt=(lang,d,o)=>new Intl.DateTimeFormat(lang==='bn'?'bn-BD':'en-GB',o).format(toDate(d));
export const num=(lang,n)=>n.toLocaleString(lang==='bn'?'bn-BD':'en-GB',{useGrouping:false});
export const strokes=(sum,d)=>`<div class="strokes" aria-hidden="true">${PRAYERS.map(p=>{const r=sum.byId.get(d+':'+p);return`<i class="${r?.status??''}${r?.fulfillmentType==='qada'?' qada':''}"></i>`}).join('')}</div>`;
export const cell=(ctx,sum,d,today)=>{const{t,lang}=ctx,n=sum.level(d),q=sum.qadaCount?.(d)??0,qual=sum.quality?.(d)??0,ot=sum.onTimeCount?.(d)??0,label=`${fmt(lang,d,{day:'numeric',month:'long'})}: ${num(lang,n)}/${num(lang,5)} ${t('done')}${q?` (${num(lang,ot)} ${t('on_time')}, ${num(lang,q)} ${t('qada')})`:''}`; return`<button id="d-${d}" class="cell l${n}${q?' has-qada':''}${d===today?' now':''}"${n?` style="--q:${(qual/100).toFixed(2)}"`:''} data-day="${d}" aria-label="${label}" title="${label}"${d===ctx.date?' aria-current="date"':''}${d>today?' disabled':''}><span>${num(lang,toDate(d).getDate())}</span><small aria-hidden="true">${n===5&&!q?'✓':n?num(lang,n)+(q?'•':''):''}</small></button>`};
export const five=(ctx,sum,d)=>`<ol class="five">${PRAYERS.map(p=>{const s=sum.byId.get(d+':'+p)?.status;return`<li class="${s==='fulfilled'?'on':s==='missed'?'no':''}"><i aria-hidden="true">${s==='fulfilled'?'✓':s==='missed'?'✕':''}</i><span>${ctx.t(p)}</span><span class="sr">${ctx.t(s==='fulfilled'?'done':s==='missed'?'missed':'pending')}</span></li>`}).join('')}</ol>`;
export const palettes=({t,state})=>`<div class="pals" role="group" aria-label="${t('colour')}"><span>${t('colour')}</span>${PALETTES.map(c=>`<button id="pal-${c}" data-palette="${c}" data-heat="${c}" aria-pressed="${state.palette===c}" aria-label="${t(c)}" title="${t(c)}"><i></i></button>`).join('')}</div>`;
/* Every missed record is listed, grouped by month. */
function owed({t,lang},list){if(!list.length)return`<p class="muted">${t('none')}</p>`;const months=new Map();for(const o of list){const m=o.date.slice(0,7);months.set(m,[...(months.get(m)??[]),o])}
 return[...months].map(([m,items],i)=>`<details id="m-${m}"${i?'':' open'}><summary>${fmt(lang,m+'-01',{month:'long',year:'numeric'})} (${num(lang,items.length)})</summary><ul class="owed">${items.map(o=>`<li><button class="link" id="o-${o.date}-${o.prayer}" data-day="${o.date}">${t(o.prayer)}, ${fmt(lang,o.date,{day:'numeric',month:'short'})}</button><button id="q-${o.date}-${o.prayer}" data-date="${o.date}" data-prayer="${o.prayer}" data-act="qada">${t('madeUp')}</button></li>`).join('')}</ul></details>`).join('')}
export function salah(ctx){const{t,lang,records,state}=ctx,today=iso(new Date()),d=ctx.date??today,sum=summarize(records,today),n=sum.level(d),past=d<today;
 const rows=PRAYERS.map(p=>{const r=sum.byId.get(d+':'+p),s=r?.status,type=r?.fulfillmentType;
  const label=type?t(type):s==='missed'?t('missed'):past?t('unrecorded'):t('pending');
  const b=a=>`<button id="${p}-${a}" data-prayer="${p}" data-act="${a}" aria-pressed="${a===type||(a==='missed'&&s==='missed')}" aria-label="${t(p)}: ${t(a)}">${t(a)}</button>`;
  return`<li class="${type?'ok':s==='missed'?'due':''}"><span class="mk" aria-hidden="true">${type?'✓':s==='missed'?'✕':''}</span><div class="nm"><b>${t(p)}</b><small>${label}</small></div><div class="acts">${b('on_time')}${past||s==='missed'||type==='qada'?b('qada'):''}${b('missed')}</div></li>`}).join('');
 const m=ctx.month??d.slice(0,7),first=m+'-01',lead=(toDate(first).getDay()+1)%7;let days='';
 for(let x=first;x.startsWith(m);x=addDays(x,1))days+=cell({...ctx,date:d},sum,x,today);
 const stat=(k,v)=>`<div><dt>${t(k)}</dt><dd>${v}</dd></div>`;
 return`<h1>${t('salah')}</h1><div class="tracker" data-heat="${state.palette}"><div>
<div class="daybar"><button id="prev" data-day="${addDays(d,-1)}" aria-label="${t('prevDay')}">‹</button><input id="pick-day" type="date" value="${d}" max="${today}" aria-label="${t('date')}"><button id="next" data-day="${addDays(d,1)}" aria-label="${t('nextDay')}"${d>=today?' disabled':''}>›</button><button id="today" data-day="${today}">${t('today')}</button></div>
<section class="summary"><div><h2>${fmt(lang,d,{weekday:'long',day:'numeric',month:'long'})}</h2><p><strong>${num(lang,n)}/${num(lang,5)}</strong> ${t(n===5?'complete':'done')}</p></div>${strokes(sum,d)}</section>
<ul class="prayers">${rows}</ul>${past&&PRAYERS.some(p=>(sum.byId.get(d+':'+p)?.status??'pending')==='pending')?`<p><button id="rest">${t('markRest')}</button></p>`:''}<p class="muted">${t('hint')}</p></div><div>
<section class="box"><div class="month"><button id="pm" data-month="${addDays(first,-1).slice(0,7)}" aria-label="${t('prevMonth')}">‹</button><h2>${fmt(lang,first,{month:'long',year:'numeric'})}</h2><button id="nm" data-month="${addDays(first,31).slice(0,7)}" aria-label="${t('nextMonth')}"${m>=today.slice(0,7)?' disabled':''}>›</button></div>
<div class="cal">${t('week').split(' ').map(w=>`<em>${w}</em>`).join('')}${'<i></i>'.repeat(lead)}${days}</div>
<div class="legend" aria-hidden="true">${num(lang,0)}${[0,1,2,3,4,5].map(i=>`<i class="cell l${i}"></i>`).join('')}${num(lang,5)}</div>
${palettes(ctx)}</section>
<dl class="stats">${stat('streak',num(lang,sum.current))}${stat('longest',num(lang,sum.longest))}<div><dt>${lang==='bn'?'সময়মতো ধারা':'On-time streak'}</dt><dd>${num(lang,sum.onTimeStreak??0)}</dd></div><div><dt>${t('on_time')} / ${t('qada')}</dt><dd>${num(lang,sum.onTimeTotal??0)} / ${num(lang,sum.qadaTotal??0)}</dd></div>${stat('full',num(lang,sum.full))}${stat('partial',num(lang,sum.partial))}${stat('total',num(lang,sum.total))}${stat('unknown2',num(lang,sum.unrecorded))}${stat('rate',sum.percent===null?'–':num(lang,sum.percent)+'%')}</dl>
<p class="muted">${t('rateNote')}</p>
<section class="box" id="owed"><h2>${t('owed')} (${num(lang,sum.outstanding.length)})</h2>${owed(ctx,sum.outstanding)}</section></div></div>`}
