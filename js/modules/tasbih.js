import{tx}from'../services/database.js';import{iso}from'../services/tracker.js';import{num}from'./salah.js';import*as T from'../services/tasbih.js';import{setTasbihSnapshot}from'../services/activity.js';
import{loadAfterSalah,saveAfterSalah,loadAmalDataset,getCachedAmalDataset,tasbihFatimahStatus,setTasbihStep,incrementTasbihStep,undoTasbihStep,resetTasbihFatimah,confirmTasbihFatimah,confirmAlreadyRecited,TASBIH_FATIMAH_TARGETS}from'../services/after-salah.js';
import{triggerCycleCelebration,markAfterSalahReturn}from'./after-salah.js';
let d=null,ctx,edit=null,panel=null,at={},chain=Promise.resolve(),asDatasetLoading=false;
/* Read, change and write in one transaction, so quick taps and other tabs cannot overwrite each other. */
const change=fn=>chain=chain.catch(()=>{}).then(async()=>{let next;await tx(['settings'],'readwrite',s=>{const g=s.get('tasbih');g.onsuccess=()=>{const go=x=>{fn?.(x);s.put(x,'tasbih');next=x};if(g.result)go(g.result);else{const p=s.get('play');p.onsuccess=()=>go(T.migrate(p.result))}}});d=next;if(next)setTasbihSnapshot(next);return d});
export const tasbihLoad=()=>change();
export const tasbihSnapshot=()=>d;
/* 0.23.0: Selects an existing built-in or custom dhikr without pushing built-ins into custom (preserves T.valid). */
export const tasbihSelect=({id,target=0})=>change(x=>{const isB=T.BUILTIN.some(b=>b[0]===id);const isC=x.custom.some(c=>c.id===id);if(isB||isC){x.at=id;if(target>0&&!x.targets[id])x.targets[id]=target;}});
/* 0.15.0: lets Daily Dhikr open the counter on one of its entries. The entry becomes a custom Dhikr with a fixed id, so starting it again reuses
   the same one, and it is selected. A target is set only when one is passed and none was set before. Counting itself is unchanged. */
export const tasbihStart=({id,name,meaning='',target=0})=>change(x=>{const c=x.custom.find(y=>y.id===id);if(c)Object.assign(c,{name,meaning});else x.custom.push({id,name,meaning});x.at=id;if(target>0&&!x.targets[id])x.targets[id]=target});
/* Set when Daily Dhikr opened the counter (#dhikr/from/dk-12), so a way back to that entry can be shown. Read from the address, never stored. */
const cameFrom=()=>/^#dhikr\/from\/((?:dk-\d{1,5})|(?:dh-\d{3}))$/.exec(location.hash)?.[1]??null;
/* 0.26.0: Set when After Salah opened Tasbih Fatimah (#dhikr/after-salah/fajr). */
const AS_STEPS=['subhan','hamd','akbar'];
const afterSalahPrayer=()=>/^#dhikr\/after-salah\/(fajr|dhuhr|asr|maghrib|isha)$/.exec(location.hash)?.[1]??null;
function ensureAsDataset(){if(getCachedAmalDataset()||asDatasetLoading)return;asDatasetLoading=true;loadAmalDataset().then(()=>{asDatasetLoading=false;paint()}).catch(()=>{asDatasetLoading=false})}
const t=k=>ctx.t(k),N=x=>num(ctx.lang,x),esc=s=>String(s).replace(/[&<>"]/g,c=>`&#${c.charCodeAt(0)};`);
const fmtTxt=s=>esc(s).replace(/\n{2,}/g,'</p><p>').replace(/\n/g,'<br>');
const b=(v,l,cls='',x='')=>`<button id="g-${v.replace(':','-')}" data-g="${v}" class="${cls}" ${x}>${l}</button>`;
const all=()=>[...T.BUILTIN.map(([id,en,bn,me,mb])=>({id,name:ctx.lang==='bn'?bn:en,meaning:ctx.lang==='bn'?mb:me,fixed:true})),...d.custom];
const when=x=>x?new Intl.DateTimeFormat(ctx.lang==='bn'?'bn-BD':'en-GB',{hour:'numeric',minute:'2-digit'}).format(x):'—';
const select=(key,label,value,opts,zero)=>`<label>${t(label)}<select data-set="${key}">${[...new Set([...opts,value])].map(o=>`<option value="${o}"${o===value?' selected':''}>${o?N(o):t(zero)}</option>`).join('')}<option value="custom">${t('customValue')}</option></select></label>`;
function afterSalahBanner(prayer){
 ensureAsDataset();
 const asState=loadAfterSalah(),ts=tasbihFatimahStatus(asState.prayers[prayer].activeCycle.tasbih),ds=getCachedAmalDataset(),item=ds?.items?.find(x=>x.id==='tasbih_fatimah');
 const labels=ctx.lang==='bn'?{subhan:'সুবহানাল্লাহ',hamd:'আলহামদুলিল্লাহ',akbar:'আল্লাহু আকবার'}:{subhan:'SubhanAllah',hamd:'Alhamdulillah',akbar:'Allahu Akbar'};
 const stepsHtml=AS_STEPS.map((k,i)=>{const val=ts[k],max=TASBIH_FATIMAH_TARGETS[k],done=val>=max,active=ts.currentStep===i;
  return`<button type="button" class="as-tb-step${active?' is-active':''}${done?' is-done':''}" data-as-tb="step" data-step="${i}" aria-pressed="${active}"><span>${N(i+1)}. ${esc(labels[k])}</span><b>${N(val)}/${N(max)}${done?' ✓':''}</b></button>`}).join('');
 const bodyHtml=item?`${item.arabic?`<p class="as-arabic" lang="ar" dir="rtl">${esc(item.arabic)}</p>`:''}${item.pronunciation_bn?`<p class="as-pron" lang="bn"><span class="as-inline-lbl">${esc(t('as_pronunciation'))}</span> ${esc(item.pronunciation_bn)}</p>`:''}${item.meaning_bn?`<p class="as-mean" lang="bn"><span class="as-inline-lbl">${esc(t('as_meaning'))}</span> ${esc(item.meaning_bn)}</p>`:''}${item.virtues_bn?`<div class="as-virtues-body" lang="bn"><p>${fmtTxt(item.virtues_bn)}</p></div>`:''}`:'';
 const finalReadyHtml=item?`<div class="as-tb-final"><h3>${esc(t('as_finalDeclaration'))}</h3>${bodyHtml}<div class="as-card-acts"><button type="button" class="as-btn as-btn-primary" data-as-tb="confirm">${esc(t('as_confirmAndReturn'))}</button></div></div>`:'';
 const previewHtml=item?`<div class="as-tb-final"><h3>${esc(t('as_finalDeclaration'))}</h3>${bodyHtml}<div class="as-card-acts"><button type="button" class="as-already-link" data-as-tb="already">${esc(t('as_alreadyRecited'))}</button></div></div>`:'';
 return`<section class="as-tasbih-banner" aria-label="${esc(t('as_tasbihGuidedTitle').replace('{prayer}',t(prayer)))}">
  <div class="as-tb-top"><p class="as-tb-title">${esc(t('as_tasbihGuidedTitle').replace('{prayer}',t(prayer)))}</p><span class="as-tb-total">${N(ts.total)} / ${N(ts.targetTotal)}</span></div>
  <div class="as-tb-steps" role="group" aria-label="${esc(t('as_tasbihStepsLabel'))}">${stepsHtml}</div>
  ${ts.allCountsMet?finalReadyHtml:(item?`<details class="as-tb-preview" id="as-tb-preview"><summary>${esc(t('as_viewFinalDeclaration'))}</summary>${previewHtml}</details>`:'')}
  <div class="as-tb-foot"><a class="back" href="#salah/after/${prayer}" data-as-tb="back">‹ ${esc(t('as_backToAfterSalah'))}</a></div>
 </section>`;
}
function view(){const asPrayer=afterSalahPrayer(),asState=asPrayer?loadAfterSalah():null,asStatus=asPrayer?tasbihFatimahStatus(asState.prayers[asPrayer].activeCycle.tasbih):null,asKey=asStatus?AS_STEPS[asStatus.currentStep]:null;
 const c=asKey?(all().find(x=>x.id===asKey)??all()[0]):(all().find(x=>x.id===d.at)??all()[0]);
 const n=asStatus?asStatus[asKey]:T.total(d.active[c.id]);
 const cy=asStatus?null:T.cycles(n,d.cycle);
 const target=asStatus?TASBIH_FATIMAH_TARGETS[asKey]:(d.targets[c.id]??0);
 const st=T.stats(d,iso(new Date())),ed=d.custom.find(x=>x.id===edit),off=n?'':'aria-disabled="true"';
 const row=x=>b('pick:'+x.id,`<span>${esc(x.name)}<small>${esc(x.meaning)}</small></span><b>${d.active[x.id]?N(T.total(d.active[x.id])):''}</b>`,'row-d',`aria-pressed="${x.id===c.id}"`);
 const sheet=(id,title,inner)=>`<dialog id="s-${id}" aria-labelledby="s-${id}-h"><div><header><h2 id="s-${id}-h">${t(title)}</h2>${b('close','✕','icon',`aria-label="${t('close')}"`)}</header>${inner}</div></dialog>`;
 const from=cameFrom(),top=`${from?`<p class="dk-return"><a class="back" href="#knowledge/dhikr/${from}">${t('dk_backToDhikr')}</a></p>`:''}${asPrayer?afterSalahBanner(asPrayer):''}<div class="thead"><h1>${t('tasbih')}</h1>${b('open:set','⚙','icon',`aria-label="${t('settings')}" aria-haspopup="dialog"`)}</div>
<div class="current"><div><h2>${esc(c.name)}</h2><p>${esc(c.meaning)}</p></div>${asPrayer?'':b('open:pick',t('change'),'',`aria-haspopup="dialog"`)}</div>`;
 const face=`<strong>${N(n)}</strong><span>${t('tapHint')}</span>`;
 const undoOff=asStatus?(asStatus.total?'':'aria-disabled="true"'):off;
 const rest=`<p class="cyc">${cy?`<b>${cy.full?t('cycleDone'):`${N(cy.part)} / ${N(d.cycle)}`}</b><small>${t('cyclesDone')}: ${N(cy.done)}. ${t('remaining')}: ${N(cy.full?d.cycle:cy.left)}</small>`:(asStatus?`<b>${N(n)} / ${N(target)}</b><small>${esc(t('as_tasbihStepProgress').replace('{step}',N(asStatus.currentStep+1)).replace('{total}',N(asStatus.total)))}</small>`:'')}</p>
${target?`<div class="goal"><span>${n>=target?t('reached'):`${t('target')}: ${N(n)} / ${N(target)}`}</span><progress max="${target}" value="${Math.min(n,target)}"></progress></div>`:''}
<div class="acts">${b('undo',t('undoOne'),'',undoOff)}${b('reset',t('reset'),'',asPrayer?(asStatus.total?'':'aria-disabled="true"'):off)}${asPrayer?'':b('end',t('endSession'),'primary',off)}</div>
<p class="mid sum">${t('todayCount')}: <b>${N(st.today)}</b>. ${t('lifetime')}: <b>${N(st.all)}</b>. ${t('sessions')}: <b>${N(st.sessions)}</b></p>
<h2>${t('history')}</h2>${d.history.length?d.history.slice(0,ctx.all?undefined:10).map(h=>{const x=all().find(y=>y.id===h.dhikr);return`<details class="hist" id="h-${h.id}"><summary><span>${esc(x?.fixed?x.name:h.name)}</span><time>${h.date}</time><b>${N(h.total)}</b></summary><p>${t('started')}: ${when(h.started)}. ${t('ended')}: ${when(h.ended)}. ${t('cycleSize')}: ${h.cycle?`${N(h.cycle)}. ${t('cyclesDone')}: ${N(Math.floor(h.total/h.cycle))}`:'—'}. ${t('target')}: ${h.reached?t('reached'):h.target?N(h.target):'—'}</p></details>`}).join(''):`<p>${t('noHistory')}</p>`}${d.history.length>10&&!ctx.all?b('all',t('viewAll')):''}
${sheet('pick','choose',`<h3>${t('daily')}</h3>${all().filter(x=>x.fixed).map(row).join('')}<h3>${t('mine')}</h3>${d.custom.map(row).join('')}${c.fixed?'':`<div class="acts">${b('edit',t('editDhikr'))}${b('del',t('remove'))}</div>`}<h3>${t(ed?'editDhikr':'addDhikr')}</h3><input id="g-name" maxlength="60" aria-label="${t('dName')}" placeholder="${t('dName')}" value="${ed?esc(ed.name):''}"><input id="g-meaning" maxlength="200" aria-label="${t('meaning')}" placeholder="${t('meaning')}" value="${ed?esc(ed.meaning):''}">${b('save',t('save'),'primary')}`)}
${sheet('set','settings',`${select('cycle','cycleSize',d.cycle,[33,100,0],'noGroup')}<p>${t('cycleHelp')}</p>${select('target','target',target,[0,33,100],'none')}<p>${t('targetHelp')}</p><label>${t('vibration')}<input type="checkbox" data-set="vib"${d.vib?' checked':''}></label><p>${t('vibHelp')}</p><label class="switch calm-orb-tasbih"><span><b>${t('calmOrb')}</b></span><input id="calm-orb" type="checkbox"${ctx.state?.calm?' checked':''}></label><p>${t('calmOrbHelp')}</p>`)}`;
 return{top,face,rest,label:`${c.name}: ${n}. ${t('tapHint')}`,p:asStatus?(Math.min(100,n/target*100)):(cy?(cy.full?100:cy.part/d.cycle*100):0)}}
function body(){if(!d)return`<h1>${t('tasbih')}</h1><p>${t('fail')}</p>`;const v=view();return`<div id="p-top">${v.top}</div><div class="dial" style="--p:${v.p}"><button id="g-tap" data-g="tap" class="orb" aria-label="${esc(v.label)}">${v.face}</button></div><div id="p-rest">${v.rest}</div>`}
export const tasbihView=c=>{ctx={...c,all:ctx?.all};panel=edit=null;const p=afterSalahPrayer();if(p){ensureAsDataset();const st=tasbihFatimahStatus(loadAfterSalah().prayers[p].activeCycle.tasbih);const k=AS_STEPS[st.currentStep];if(d&&d.at!==k)tasbihSelect({id:k})}return`<div id="play">${body()}</div>`};
/* The dial button stays in the page between counts, so its press movement is never cut off. */
function paint(){const root=document.querySelector('#play');if(!root)return;if(!d||!root.querySelector('.orb')){root.innerHTML=body();return}
 const v=view(),open=[...root.querySelectorAll('details[open]')].map(x=>x.id),f=document.activeElement?.id,scroll=root.querySelector('dialog[open]>div')?.scrollTop??0,orb=root.querySelector('.orb');
 root.querySelector('#p-top').innerHTML=v.top;root.querySelector('#p-rest').innerHTML=v.rest;orb.innerHTML=v.face;orb.setAttribute('aria-label',v.label);root.querySelector('.dial').style.setProperty('--p',v.p);
 for(const i of open){const x=document.getElementById(i);if(x)x.open=true}
 if(panel){const s=document.getElementById('s-'+panel);s.showModal();s.firstChild.scrollTop=scroll}
 if(f)document.getElementById(f)?.focus({preventScroll:true})}
const calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const notify=m=>{const el=document.querySelector('#toast');el.textContent=m;setTimeout(()=>{if(el.textContent===m)el.textContent=''},3500)};
/* Runs only after the count has been committed. */
function feedback(x,point){T.buzz(x,navigator);const n=T.total(x.active[x.at]),dial=document.querySelector('#play .dial');if(n===x.targets[x.at])notify(t('reached'));if(!dial||calm())return;
 const orb=dial.querySelector('.orb'),box=orb.getBoundingClientRect(),r=document.createElement('i');r.className='ripple';
 r.style.left=(point.x?point.x-box.left:box.width/2)+'px';r.style.top=(point.y?point.y-box.top:box.height/2)+'px';orb.append(r);
 const gone=()=>r.remove();r.animate([{transform:'translate(-50%,-50%) scale(.2)',opacity:.45},{transform:'translate(-50%,-50%) scale(6)',opacity:0}],{duration:450,easing:'ease-out'}).finished.then(gone,gone);
 orb.querySelector('strong').animate([{transform:'scale(1.09)'},{transform:'scale(1)'}],{duration:180,easing:'ease-out'});
 if(x.cycle&&n%x.cycle===0){const halo=document.createElement('i');halo.className='halo';dial.append(halo);const end=()=>halo.remove();halo.animate([{opacity:0,transform:'scale(.94)'},{opacity:.85,transform:'scale(1)',offset:.3},{opacity:0,transform:'scale(1.07)'}],{duration:900,easing:'ease-out'}).finished.then(end,end);document.querySelector('#play .cyc')?.animate([{transform:'scale(1.2)',color:'var(--accent)'},{transform:'scale(1)'}],{duration:700})}}
const run=(fn,after)=>change(fn).then(x=>{paint();after?.(x)},()=>notify(t('fail')));
function click(e){if(e.target.matches('#play dialog')){panel=edit=null;e.target.close();return}
 const asBtn=e.target.closest('#play [data-as-tb]');
 if(asBtn){const p=afterSalahPrayer();if(!p)return;const act=asBtn.dataset.asTb;
  if(act==='step'){const idx=Number(asBtn.dataset.step)||0;const next=setTasbihStep(loadAfterSalah(),p,idx);saveAfterSalah(next);run(x=>{x.at=AS_STEPS[idx]});return}
  if(act==='back'){markAfterSalahReturn(p,'tasbih_fatimah');return}
  if(act==='confirm'||act==='already'){
   if(act==='already'&&!confirm(t('as_alreadyBody').replace('{item}',ctx.lang==='bn'?'তাসবিহে ফাতিমা':'Tasbih Fatimah')))return;
   const ds=getCachedAmalDataset();const finish=data=>{const res=act==='already'?confirmAlreadyRecited(loadAfterSalah(),p,'tasbih_fatimah',data):confirmTasbihFatimah(loadAfterSalah(),p,data);saveAfterSalah(res.state);if(res.cycleCompleted){const c=res.state.prayers[p].completedCyclesCount;triggerCycleCelebration(p,c,res.undoSnapshot||null);notify(t('as_cycleDoneToast').replace('{prayer}',t(p)).replace('{count}',N(c)))}else{notify(t('as_tasbihConfirmed'))}markAfterSalahReturn(p,'tasbih_fatimah');location.hash=`#salah/after/${p}`};if(ds)finish(ds);else loadAmalDataset().then(finish).catch(()=>notify(t('fail')));return}}
 const el=e.target.closest('#play [data-g]');if(!el||!d)return;const[a,arg]=el.dataset.g.split(':'),day=iso(new Date()),name=all().find(x=>x.id===d.at)?.name??'',asPrayer=afterSalahPrayer();
 if(a==='tap'){const point={x:e.clientX,y:e.clientY};
  if(asPrayer){let curSt=tasbihFatimahStatus(loadAfterSalah().prayers[asPrayer].activeCycle.tasbih),fromKey=AS_STEPS[curSt.currentStep],stepKey=fromKey,prevVal=curSt[fromKey];
   let nextAs=incrementTasbihStep(loadAfterSalah(),asPrayer,fromKey,new Date(),{trackSession:true});
   let nextSt=tasbihFatimahStatus(nextAs.prayers[asPrayer].activeCycle.tasbih);
   const didInc=nextSt[fromKey]>prevVal;
   if(nextSt[fromKey]>=TASBIH_FATIMAH_TARGETS[fromKey]&&curSt.currentStep<2){const nxtIdx=curSt.currentStep+1;nextAs=setTasbihStep(nextAs,asPrayer,nxtIdx);stepKey=AS_STEPS[nxtIdx];notify(t('as_tasbihNextStep'))}
   else if(nextSt.allCountsMet&&!curSt.allCountsMet){notify(t('as_tasbihReadyConfirm'))}
   saveAfterSalah(nextAs);
   run(x=>{x.at=fromKey;if(didInc)T.add(x,day,Date.now());if(x.at!==stepKey)x.at=stepKey},x=>feedback(x,point));return}
  run(x=>T.add(x,day,Date.now()),x=>feedback(x,point))}
 if(a==='open'){panel=arg;document.getElementById('s-'+arg).showModal()}
 if(a==='close'){panel=edit=null;el.closest('dialog').close()}
 if(a==='pick'){edit=panel=null;el.closest('dialog').close();run(x=>x.at=arg)}
 if(a==='undo'){if(asPrayer){const res=undoTasbihStep(loadAfterSalah(),asPrayer);if(!res.undone)return;saveAfterSalah(res.state);run(x=>{x.at=res.stepKey;if(res.hadSessionCount)T.undo(x)});return}run(T.undo)}
 if(a==='reset'){if(asPrayer){const curSt=tasbihFatimahStatus(loadAfterSalah().prayers[asPrayer].activeCycle.tasbih);if(curSt.total&&confirm(t('as_tasbihResetConfirm'))){saveAfterSalah(resetTasbihFatimah(loadAfterSalah(),asPrayer));run(x=>{x.at='subhan'})}return}if(T.total(d.active[d.at])&&confirm(t('askReset')))run(T.reset)}
 if(a==='end'&&T.total(d.active[d.at])&&confirm(t('askEnd')))run(x=>T.end(x,name,day,Date.now()));
 if(a==='all'){ctx.all=true;paint()}
 if(a==='edit'){edit=d.at;paint();document.querySelector('#g-name').focus()}
 if(a==='del'&&confirm(t('askDel'))){const id=d.at;run(x=>{T.end(x,name,day,Date.now(),id);x.custom=x.custom.filter(c=>c.id!==id);x.at='subhan'})}
 if(a==='save'){const n=document.querySelector('#g-name').value.trim(),meaning=document.querySelector('#g-meaning').value.trim(),id=edit,fresh='c'+Date.now();if(!n)return;edit=panel=null;el.closest('dialog').close();
  run(x=>{const c=x.custom.find(y=>y.id===id);if(c)Object.assign(c,{name:n,meaning});else{x.custom.push({id:fresh,name:n,meaning});x.at=fresh}})}}
function set(e){const el=e.target.closest('#play [data-set]');if(!el)return;const k=el.dataset.set;if(k==='vib')return run(x=>x.vib=el.checked);
 const v=el.value==='custom'?parseInt(prompt(t('customValue'))):+el.value;if(!(v>=0&&v<=1e6))return paint();run(x=>{if(k==='cycle')x.cycle=v;else x.targets[x.at]=v})}
/* The pressed look is one class. Every path that can end a press removes it, so it cannot stick.
   Counting happens only on click, so a press that is cancelled never counts and a tap is never counted twice. */
const orbOf=e=>e.target.closest?.('#play .orb');
const releaseAll=()=>document.querySelectorAll('#play .orb.is-pressed').forEach(o=>o.classList.remove('is-pressed'));
const onPointerDown=e=>{const o=e.button===0&&orbOf(e);if(o)o.classList.add('is-pressed')};
const onPointerMove=e=>{if(!orbOf(e))releaseAll()};
const onKeyDown=e=>{const o=orbOf(e);if(!o)return;if(e.repeat)e.preventDefault();else if(e.key==='Enter'||e.key===' ')o.classList.add('is-pressed')};
const onKeyUp=e=>{if(e.key==='Enter'||e.key===' ')releaseAll()};
let bound=false;
/* Listeners are added once, so re-running init can never double a count. */
export async function tasbihInit(){
 if(!bound){bound=true;
  document.addEventListener('click',click);
  document.addEventListener('change',set);
  document.addEventListener('cancel',e=>{if(e.target.closest?.('#play'))panel=edit=null},true);
  document.addEventListener('pointerdown',onPointerDown);
  document.addEventListener('pointermove',onPointerMove);
  for(const type of['pointerup','pointercancel','lostpointercapture'])document.addEventListener(type,releaseAll);
  document.addEventListener('keydown',onKeyDown);
  document.addEventListener('keyup',onKeyUp);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)releaseAll()});
  window.addEventListener('blur',releaseAll);
  document.addEventListener('touchstart',()=>{},{passive:true});
 }
 await tasbihLoad()}
