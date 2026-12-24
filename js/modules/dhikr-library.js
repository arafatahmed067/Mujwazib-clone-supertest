/* Daily Dhikr (0.15.0), shown inside Knowledge at #knowledge/dhikr.
   Routes (the part after #knowledge/dhikr/):  (none) dashboard,  all  library,  c-<categoryId>  one category,  o-<occasion>  one daily occasion,  dk-<n>  one entry.
   knowledge.js owns the address, history and Back button; this file renders the pages and handles their own controls.
   Text always comes from data/deenone-duas.json through services/dhikr.js and is shown unchanged. */
import{num}from'./salah.js';
import{iso}from'../services/tracker.js';
import{knowledgeChange,knowledgeState}from'../services/knowledge.js';
import{pulse}from'../services/motion.js';
import{tasbihStart}from'./tasbih.js';
import*as D from'../services/dhikr.js';

let ctx=null,lib=null,status='idle',shownDay=null,timer=null,io=null,bound=false,route={view:'home'};
const views=new Map();       // per-list filters, kept while the app is open: 'all', 'c-8', 'o-sleep'
const t=k=>ctx.t(k),isBn=()=>ctx?.lang==='bn',N=x=>num(ctx.lang,x);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
const fmt=(key,o)=>Object.entries(o).reduce((s,[k,v])=>s.replace(`{${k}}`,v),t(key));
const today=()=>iso(new Date());
const STAR='<svg class="star" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 17l-5.4 2.9 1.1-6.1L3.2 9.6l6.1-.8z"/></svg>';
const catName=c=>c?(isBn()?c.name:c.nameEn||c.name):'';
const catsOf=e=>e.cats.map(c=>lib.catById.get(c)).filter(Boolean);

export const setDhikrContext=c=>{ctx={...c}};
export function dhikrState(){return{status,lib}}
/* Starts loading the bundled dataset once. done() runs when it is ready or has failed. */
export function dhikrEnsure(done){
 if(lib){return}
 if(status==='loading')return;status='loading';
 D.loadDhikr().then(async d=>{if(d.legacyIdMap&&Object.keys(d.legacyIdMap).length){try{const changed=await knowledgeChange(k=>D.migrateDhikrState(k,d));if(changed)console.info('Daily Dhikr: safely migrated',changed,'saved references by exact Arabic+reference match')}catch(err){console.warn('Daily Dhikr saved-reference migration was not applied; existing records remain unchanged.',err)}}lib=d;status='ready';if(d.problems.length)console.warn('dhikr data: skipped',d.problems)},e=>{console.warn(e);status='error'}).finally(()=>done?.())}
export const dhikrCount=()=>lib?.total??null;

/* ---------- small pieces ---------- */
const fav=e=>{const on=D.isFav(knowledgeState(),e.id),l=t(on?'kn_unfav':'kn_fav');
 return`<button type="button" class="kn-fav fav-btn dk-fav" data-dk="fav" data-id="${e.id}" aria-pressed="${on}" aria-label="${l}" title="${l}">${STAR}</button>`};
/* Glass checkbox: a real checkbox, so keyboard, screen readers and forms behave normally. The 44px label is the touch target. */
const check=(e,done,big=false)=>`<label class="dk-cw${big?' dk-cw-big':''}" title="${t('dk_markDone')}"><input type="checkbox" class="dk-chk" data-dk="done" data-id="${e.id}"${done?' checked':''}><span class="sr">${esc(t('dk_markDone'))}: ${esc(e.name)}</span></label>`;
const bar=(p,label)=>`<span class="kn-bar dk-bar" role="progressbar" aria-label="${esc(label)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${p.pct}"><i style="--p:${p.total?p.done/p.total:0}"></i></span>`;
const snippet=(s,n=90)=>{const x=s.replace(/\s+/g,' ').trim();return x.length>n?x.slice(0,n-1)+'…':x};
const safeSourceUrl=value=>{try{const u=new URL(String(value??''));return u.protocol==='https:'||u.protocol==='http:'?u.href:null}catch{return null}};
const sourceCredit=()=>lib.isCurated?esc(lib.meta.source||'MUWAZIB Dhikr dataset'):t('dk_credit');

function row(e,done){
 const c=lib.catById.get(e.cat),en=!isBn()&&D.hasEnglish(e)?snippet(e.en):'';
 return`<li class="kn-row dk-row${done?' is-done':''}">${check(e,done)}<button class="kn-main" data-kn="go" data-p="dhikr" data-id="${e.id}"><span>${esc(e.name)}</span><small>${esc(catName(c))}${e.ref?` · ${esc(snippet(e.ref,48))}`:''}</small>${en?`<small class="dk-en" lang="en">${esc(en)}</small>`:''}</button>${fav(e)}</li>`}

/* ---------- state of a list page ---------- */
function viewState(key){
 if(!views.has(key))views.set(key,{q:'',cat:route.cat??null,grp:null,status:'all',sort:key==='all'?'id':'chapter',shown:D.PAGE_SIZE});
 return views.get(key)}
const keyOf=r=>r.view==='all'?'all':r.view==='cat'?'c-'+r.cat:r.view==='occasion'?'o-'+r.key:'all';

/* ---------- list ---------- */
function listItems(vs,scopeFixed){
 const k=knowledgeState(),day=today(),done=D.doneOn(k,day);
 let items;
 if(route.view==='occasion')items=D.occasionEntries(lib,route.key).filter(e=>(vs.grp===null||e.grp===vs.grp)&&(vs.status==='all'||(vs.status==='done'&&done.has(e.id))||(vs.status==='todo'&&!done.has(e.id))||(vs.status==='fav'&&D.isFav(k,e.id)))&&(!D.terms(vs.q).length||D.terms(vs.q).every(x=>D.blob(e,lib).includes(x)))).sort(vs.sort==='id'?(a,b)=>a.gid-b.gid:(a,b)=>a.idx-b.idx);
 else items=D.list(lib,{q:vs.q,cat:scopeFixed?route.cat:vs.cat,grp:vs.grp,status:vs.status,sort:vs.sort},k,day);
 return{items,done}}

function listHtml(vs,scopeFixed){
 const{items,done}=listItems(vs,scopeFixed);
 if(!items.length)return`<p class="kn-muted kn-empty" role="status">${t('dk_none')}</p><p><button data-dk="clear">${t('dk_clear')}</button></p>`;
 const slice=items.slice(0,vs.shown);let last=null,out='';
 for(const e of slice){
  const head=vs.sort==='chapter'?e.grp:vs.sort==='category'?catName(lib.catById.get(e.cat)):null;
  if(head!==null&&head!==last){out+=`<li class="dk-group"><h3>${esc(head)}</h3></li>`;last=head}
  out+=row(e,done.has(e.id))}
 const left=items.length-slice.length;
 return`<p class="kn-muted dk-count" role="status">${fmt('dk_showing',{a:N(slice.length),b:N(items.length)})}</p><ul class="kn-list dk-list">${out}${left>0?`<li class="dk-more"><button data-dk="more">${fmt('dk_more',{n:N(left)})}</button></li>`:''}</ul>`}

const select=(id,label,value,options)=>`<label class="dk-sel"><span>${label}</span><select data-dk-sel="${id}">${options.map(([v,l])=>`<option value="${esc(v)}"${String(v)===String(value??'')?' selected':''}>${esc(l)}</option>`).join('')}</select></label>`;
function controls(vs,scopeFixed){
 const catId=scopeFixed?route.cat:vs.cat,hasScope=catId!==null&&catId!==undefined||route.view==='occasion';
 const grps=route.view==='occasion'?[...new Set(D.occasionEntries(lib,route.key).map(e=>e.grp))]:hasScope?D.groupsOf(lib,catId):[];
 const tabs=D.STATUSES.map(s=>`<button data-dk="status" data-v="${s}" aria-pressed="${vs.status===s}">${t('dk_status_'+s)}</button>`).join('');
 return`<div class="kn-tools dk-tools"><input id="dk-q" type="search" value="${esc(vs.q)}" placeholder="${t('dk_search')}" aria-label="${t('dk_search')}" enterkeyhint="search" autocomplete="off" spellcheck="false">
<div class="dk-filters">${scopeFixed||route.view==='occasion'?'':select('cat',t('dk_category'),vs.cat??'',[['',t('dk_allCats')],...lib.categories.map(c=>[c.id,`${catName(c)} (${N(c.n)})`])])}
${grps.length>1?select('grp',t('dk_chapter'),vs.grp??'',[['',t('dk_allChapters')],...grps.map(g=>[g,g])]):''}
${select('sort',t('dk_sort'),vs.sort,D.SORTS.map(s=>[s,t('dk_sort_'+s)]))}</div>
<div class="kn-tabs dk-tabs" role="group" aria-label="${t('dk_filter')}">${tabs}</div></div>`}

function scopeEntries(){return route.view==='occasion'?D.occasionEntries(lib,route.key):route.view==='cat'?lib.byCat.get(route.cat)??[]:lib.entries}

function listPage(){
 const vs=viewState(keyOf(route)),scopeFixed=route.view==='cat';
 let title,sub='';
 if(route.view==='cat'){const c=lib.catById.get(route.cat);if(!c)return notFound();title=catName(c);sub=isBn()?c.nameEn:c.name}
 else if(route.view==='occasion'){const o=D.occasions(lib).find(x=>x.key===route.key);title=o?catName(lib.catById.get(o.cat)):t('dk_occasions');sub=route.key==='morning-evening'?t('dk_occNote'):''}
 else{title=t('dk_library');sub=fmt('dk_total',{n:N(lib.total)})}
 const p=D.progressOf(scopeEntries(),knowledgeState(),today());
 return`<div id="dk" class="dk-page"><header class="dk-title"><h2>${esc(title)}</h2>${sub?`<p class="kn-muted">${esc(sub)}</p>`:''}</header>
<p class="dk-prog"><span>${fmt('dk_ofDone',{a:N(p.done),b:N(p.total)})}</span>${bar(p,t('dk_progress'))}</p>
${controls(vs,scopeFixed)}<div id="dk-list">${listHtml(vs,scopeFixed)}</div>${notice()}</div>`}

/* ---------- dashboard ---------- */
const occCard=o=>{const es=D.occasionEntries(lib,o.key),p=D.progressOf(es,knowledgeState(),today()),title=catName(lib.catById.get(o.cat));
 return`<li><button data-kn="go" data-p="dhikr" data-id="o-${o.key}"><b>${esc(title)}</b><small>${fmt('dk_occCount',{n:N(es.length)})}</small>${bar(p,title)}<em>${fmt('dk_ofDone',{a:N(p.done),b:N(p.total)})}</em></button></li>`};
const catCard=c=>{const es=lib.byCat.get(c.id)??[],p=D.progressOf(es,knowledgeState(),today());
 return`<li><button data-kn="go" data-p="dhikr" data-id="c-${c.id}"><b>${esc(catName(c))}</b><small>${esc(isBn()?c.nameEn:c.name)} · ${fmt('dk_occCount',{n:N(c.n)})}</small>${bar(p,catName(c))}<em>${fmt('dk_ofDone',{a:N(p.done),b:N(p.total)})}</em></button></li>`};
function dashboard(){
 const k=knowledgeState(),day=today(),tot=D.totals(k,day);
 const occDefs=D.occasions(lib),occEntries=[...new Map(occDefs.flatMap(o=>D.occasionEntries(lib,o.key)).map(e=>[e.id,e])).values()],occ=D.progressOf(occEntries,k,day);
 const dateText=new Intl.DateTimeFormat(isBn()?'bn-BD':'en-GB',{weekday:'long',day:'numeric',month:'long'}).format(new Date());
 const favN=(k.dhikrFav??[]).filter(id=>lib.byId.has(id)).length;
 return`<div id="dk" class="dk-page"><p class="kn-intro">${t('dk_intro')}</p>
<section class="kn-streak dk-today" aria-labelledby="dk-today-h"><div class="kn-streak-top"><h2 id="dk-today-h">${t('dk_today')}</h2><p class="kn-goal"><b>${N(tot.today)}</b> ${t('dk_completedToday')}</p></div>
<p class="kn-muted dk-date">${esc(dateText)}</p>
${bar(occ,t('dk_occasions'))}<p class="kn-msg">${fmt('dk_occProgress',{a:N(occ.done),b:N(occ.total)})}</p>
<dl class="kn-stats"><div><dt>${t('dk_doneToday')}</dt><dd>${N(tot.today)}</dd></div><div><dt>${t('dk_lifetime')}</dt><dd>${N(tot.all)}</dd></div><div><dt>${t('dk_activeDays')}</dt><dd>${N(tot.activeDays)}</dd></div><div><dt>${t('dk_favourites')}</dt><dd>${N(favN)}</dd></div></dl>
<div class="dk-quick"><button data-kn="go" data-p="dhikr" data-id="all" class="primary">${t('dk_library')} · ${N(lib.total)}</button><button data-dk="favs">${t('dk_status_fav')}</button></div></section>
<section aria-labelledby="dk-occ-h"><h2 id="dk-occ-h" class="dk-h">${t('dk_occasions')}</h2><ul class="kn-cards">${occDefs.map(occCard).join('')}</ul><p class="kn-muted">${t('dk_occNote')}</p></section>
<section aria-labelledby="dk-c1-h"><h2 id="dk-c1-h" class="dk-h">${t('dk_catsDaily')}</h2><ul class="kn-cards">${D.dailyCats(lib).map(id=>catCard(lib.catById.get(id))).join('')}</ul></section>
<section aria-labelledby="dk-c2-h"><h2 id="dk-c2-h" class="dk-h">${t('dk_catsOther')}</h2><p class="kn-muted">${t('dk_catsOtherNote')}</p><ul class="kn-cards">${D.otherCats(lib).map(catCard).join('')}</ul></section>${notice()}</div>`}

const notice=()=>`<details class="kn-note dk-notice"><summary>${t('dk_aboutSource')}</summary><p>${t('dk_notice')}</p>${lib.meta.status?`<p class="kn-muted">${esc(lib.meta.status)}</p>`:''}<p class="kn-muted">${sourceCredit()} ${lib.meta.retrieved?`${t('dk_retrieved')}: ${esc(lib.meta.retrieved)}.`:''}</p></details>`;
const notFound=()=>`<div id="dk" class="dk-page"><p class="kn-muted">${t('kn_noResults')}</p><p><button data-kn="go" data-p="dhikr">${t('dk_title')}</button></p></div>`;

/* ---------- one entry ---------- */
const block=(label,body,cls='')=>`<section class="dk-sec"><h3>${label}</h3>${body}</section>`;
function detail(id){
 const e=lib.byId.get(id);if(!e)return notFound();
 const k=knowledgeState(),day=today(),done=D.isDone(k,id,day),pr=D.prefs(k),h=D.history(k,id),en=D.hasEnglish(e),showEn=en&&D.showEnglish(k,ctx.lang),gaps=D.gaps(e);
 const gapLabel={ar:t('dk_arabic'),tr:t('dk_translit'),bn:t('dk_meaning'),ref:t('dk_ref')};
 const cats=catsOf(e).map(c=>`<button class="dk-chip" data-kn="go" data-p="dhikr" data-id="c-${c.id}">${esc(catName(c))}</button>`).join('');
 const rep=Number.isInteger(e.rep)&&e.rep>0?e.rep:0;
 return`<div id="dk" class="dk-page"><article class="kn-detail dk-detail"><h2>${esc(e.name)}</h2>
<div class="dk-chips">${cats}${e.grp&&e.grp!==e.name?`<span class="dk-chip dk-chip-plain">${esc(e.grp)}</span>`:''}<span class="dk-chip dk-chip-plain">#${N(e.gid)}</span></div>
${rep?`<p class="dk-rep"><b>${t('dk_repeat')}:</b> ${N(rep)}</p>`:lib.isCurated&&e.count===null?`<p class="kn-muted">${t('dk_noFixedCount')}</p>`:''}${e.countNote?`<p class="kn-muted dk-count-note">${esc(e.countNote)}</p>`:''}${e.occasion?`<p class="kn-muted dk-occasion"><b>${t('dk_occasionLabel')}:</b> ${esc(e.occasion)}</p>`:''}
${e.ar?`<div class="dk-artools" role="group" aria-label="${t('dk_arSize')}"><button data-dk="ar" data-v="-1" aria-label="${t('dk_smaller')}"${pr.arSize<=1?' disabled':''}>A−</button><button data-dk="ar" data-v="1" aria-label="${t('dk_larger')}"${pr.arSize>=D.AR_SIZES.length?' disabled':''}>A+</button></div>
<p class="dk-ar" dir="rtl" lang="ar" style="font-size:${D.AR_SIZES[pr.arSize-1]}rem">${esc(e.ar)}</p>`:''}
${e.tr?block(t('dk_translit'),`<p class="kn-text dk-tr" lang="bn">${esc(e.tr)}</p>`):''}
${e.bn?block(t('dk_meaning'),`<blockquote class="kn-text dk-bn" lang="bn">${esc(e.bn)}</blockquote>`):''}
${en?`<section class="dk-sec"><h3>${t('dk_english')}</h3><button data-dk="en" aria-pressed="${showEn}"${showEn?' aria-controls="dk-en"':''}>${t(showEn?'dk_hideEn':'dk_showEn')}</button>${showEn?`<blockquote id="dk-en" class="kn-text dk-enx" lang="en">${esc(e.en)}</blockquote>`:''}</section>`:''}
<section class="dk-sec dk-src"><h3>${t('dk_ref')}</h3>${e.ref?`<p class="dk-ref" lang="bn">${esc(e.ref)}</p>`:`<p class="kn-muted">${t('dk_noRef')}</p>`}
${e.sources.length?`<ul class="dk-source-list">${e.sources.map(src=>{const u=safeSourceUrl(src.url);return`<li><b>${esc(src.name||'Source')}</b>${src.type?` <span class="kn-muted">(${esc(src.type)})</span>`:''}${src.reference?` — ${esc(src.reference)}`:''}${u?` <a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${t('dk_openSource')}</a>`:''}${Array.isArray(src.grades)&&src.grades.length?`<ul>${src.grades.map(g=>`<li>${esc(g.grade||'')} — ${esc(g.gradedBy||'')}</li>`).join('')}</ul>`:''}</li>`}).join('')}</ul>`:''}
${e.srcs.length?`<p>${e.srcs.map(u=>safeSourceUrl(u)).filter(Boolean).map(u=>`<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${t('dk_openSource')}</a>`).join(' · ')}</p>`:''}
${Array.isArray(e.authenticity?.grades)&&e.authenticity.grades.length?`<p><b>${t('dk_authenticity')}:</b></p><ul>${e.authenticity.grades.map(g=>`<li>${esc(g.grade||'')} — ${esc(g.gradedBy||'')}</li>`).join('')}</ul>`:''}
${e.trSource?`<p class="kn-muted"><b>${t('dk_translationNote')}:</b> ${esc(e.trSource)}</p>`:''}${e.note?`<p class="kn-muted"><b>${t('dk_note')}:</b> ${esc(e.note)}</p>`:''}</section>
${gaps.length?`<p class="kn-muted dk-gaps">${t('dk_gaps')} ${gaps.map(g=>esc(gapLabel[g])).join(', ')}.</p>`:''}
<section class="dk-sec dk-do"><label class="dk-donebox"><span class="dk-cw dk-cw-big"><input type="checkbox" class="dk-chk" data-dk="done" data-id="${e.id}"${done?' checked':''}></span><span><b>${t(done?'dk_doneToday':'dk_markDone')}</b><small>${h.days?fmt('dk_history',{n:N(h.days),d:esc(h.last)}):t('dk_neverDone')}</small></span></label>
<div class="kn-acts">${fav(e)}<button data-dk="start" data-id="${e.id}" class="primary">${t('dk_start')}</button><button data-dk="copy" data-id="${e.id}">${t('kn_copy')}</button></div></section>
<p class="kn-source">${sourceCredit()}</p></article></div>`}

/* ---------- page ---------- */
export function dhikrPage(r){
 route=D.parseDhikrId(r?.id);
 if(status==='error')return`<div id="dk" class="dk-page"><p class="kn-warn" role="alert">${t('dk_loadError')}</p><p><button data-dk="retry">${t('dk_retry')}</button></p></div>`;
 if(!lib)return`<div id="dk" class="dk-page"><p class="kn-muted" role="status">${t('kn_loading')}</p></div>`;
 shownDay=today();
 if(route.view==='all'||route.view==='cat'||route.view==='occasion')return listPage();
 if(route.view==='entry')return detail(route.id);
 return dashboard()}
export const dhikrHeading=()=>route.view==='cat'&&lib?catName(lib.catById.get(route.cat)):route.view==='occasion'&&lib?catName(lib.catById.get(D.occasions(lib).find(o=>o.key===route.key)?.cat)):route.view==='all'?t('dk_library'):t('kn_dhikr');

/* ---------- behaviour ---------- */
const notify=k=>{const el=document.querySelector('#toast');if(!el)return;const m=t(k);el.textContent=m;setTimeout(()=>{if(el.textContent===m)el.textContent=''},3000)};
/* Re-draws the Dhikr part of the page (not the heading) and puts focus back on the same control. */
function refresh(focus){
 const el=document.querySelector('#dk');if(!el||!ctx)return;
 const y=scrollY,sel=focus??(document.activeElement?.dataset?.dk?`[data-dk="${document.activeElement.dataset.dk}"]${document.activeElement.dataset.id?`[data-id="${document.activeElement.dataset.id}"]`:''}${document.activeElement.dataset.v?`[data-v="${document.activeElement.dataset.v}"]`:''}`:null);
 const q=document.activeElement?.id==='dk-q'?[document.activeElement.selectionStart,document.activeElement.selectionEnd]:null;
 el.outerHTML=dhikrPage({id:routeId()});
 scrollTo(0,y);
 if(q){const i=document.querySelector('#dk-q');i?.focus({preventScroll:true});try{i?.setSelectionRange(...q)}catch{}}
 else if(sel)document.querySelector(`#dk ${sel}`)?.focus({preventScroll:true});
 dhikrAfterPaint()}
const routeId=()=>location.hash.slice(1).split('/')[2]||undefined;

const withDay=fn=>knowledgeChange(k=>fn(k,today()));
async function copyEntry(id){
 const e=lib.byId.get(id);if(!e)return;
 const text=[e.name,e.ar,e.tr,e.bn,e.ref,e.countNote,e.occasion,e.note,'MUWAZIB'].filter(Boolean).join('\n\n');
 try{await navigator.clipboard.writeText(text);notify('kn_copied')}catch{notify('kn_copyFail')}}

function startCounting(id){
 const e=lib.byId.get(id);if(!e)return;
 const name=snippet(e.name,60),meaning=snippet(e.ar||e.bn||'',120),rep=Number.isInteger(e.rep)&&e.rep>0?e.rep:0;
 tasbihStart({id:e.id,name,meaning,target:rep}).then(()=>{location.hash=`#dhikr/from/${e.id}`},()=>notify('kn_saveFail'))}

function click(e){
 const el=e.target.closest?.('#kn [data-dk]');if(!el||!ctx||!lib)return;
 const a=el.dataset.dk,id=el.dataset.id;
 if(a==='fav'){knowledgeChange(k=>D.toggleFav(k,id)).then(k=>{
   const on=D.isFav(k,id),l=t(on?'kn_unfav':'kn_fav');
   for(const b of document.querySelectorAll(`#dk .dk-fav[data-id="${id}"]`)){b.setAttribute('aria-pressed',String(on));b.setAttribute('aria-label',l);b.title=l;if(b===el)pulse(b)}
   const vs=views.get(keyOf(route));if(vs?.status==='fav'&&!on)refresh()},()=>notify('kn_saveFail'));return}
 if(a==='status'){viewState(keyOf(route)).status=el.dataset.v;viewState(keyOf(route)).shown=D.PAGE_SIZE;refresh();return}
 if(a==='more'){viewState(keyOf(route)).shown+=D.PAGE_SIZE*2;refresh('[data-dk="more"]');return}
 if(a==='clear'){const vs=viewState(keyOf(route));Object.assign(vs,{q:'',grp:null,status:'all',shown:D.PAGE_SIZE});if(route.view==='all')vs.cat=null;refresh();return}
 if(a==='favs'){const vs=viewState('all');Object.assign(vs,{q:'',cat:null,grp:null,status:'fav',shown:D.PAGE_SIZE});document.querySelector('#kn [data-kn="go"][data-id="all"]')?.click();return}
 if(a==='en'){const on=el.getAttribute('aria-pressed')==='true';knowledgeChange(k=>D.setPref(k,'en',on?'off':'on')).then(()=>refresh('[data-dk="en"]'),()=>notify('kn_saveFail'));return}
 if(a==='ar'){const cur=D.prefs(knowledgeState()).arSize,next=Math.min(D.AR_SIZES.length,Math.max(1,cur+(+el.dataset.v)));if(next===cur)return;
  const p=document.querySelector('#dk .dk-ar');if(p)p.style.fontSize=D.AR_SIZES[next-1]+'rem';
  knowledgeChange(k=>D.setPref(k,'arSize',next)).then(()=>refresh(`[data-dk="ar"][data-v="${el.dataset.v}"]`),()=>notify('kn_saveFail'));return}
 if(a==='start'){startCounting(id);return}
 if(a==='copy'){copyEntry(id);return}
 if(a==='retry'){status='idle';dhikrEnsure(()=>refresh());refresh();return}}

function change(e){
 const el=e.target;if(!ctx||!lib)return;
 if(el.matches?.('#kn input[data-dk="done"]')){const id=el.dataset.id,want=el.checked;
  withDay((k,day)=>{if(D.isDone(k,id,day)!==want)D.toggleDone(k,id,day)}).then(k=>{
   const on=D.isDone(k,id,today());document.querySelectorAll(`#dk input[data-dk="done"][data-id="${id}"]`).forEach(c=>{c.checked=on});
   refresh(`input[data-dk="done"][data-id="${id}"]`)},()=>{notify('kn_saveFail');el.checked=!want});return}
 const s=el.closest?.('#kn select[data-dk-sel]');
 if(s){const vs=viewState(keyOf(route)),v=s.value,key=s.dataset.dkSel;
  if(key==='cat'){vs.cat=v===''?null:+v;vs.grp=null}else if(key==='grp')vs.grp=v===''?null:v;else if(key==='sort')vs.sort=v;
  vs.shown=D.PAGE_SIZE;refresh(`select[data-dk-sel="${key}"]`)}}

let typing=0;
function input(e){
 if(e.target.id!=='dk-q'||!ctx||!lib)return;
 const vs=viewState(keyOf(route));vs.q=e.target.value;vs.shown=D.PAGE_SIZE;
 clearTimeout(typing);typing=setTimeout(()=>{const box=document.querySelector('#dk-list');if(box){box.innerHTML=listHtml(vs,route.view==='cat');dhikrAfterPaint()}},110)}

/* Loads more rows by itself when the "Show more" button scrolls into view; the button also works on its own. */
export function dhikrAfterPaint(){
 io?.disconnect();io=null;
 const more=document.querySelector('#dk .dk-more button');
 if(more&&'IntersectionObserver'in self){io=new IntersectionObserver(es=>{if(es.some(x=>x.isIntersecting)){io.disconnect();more.click()}},{rootMargin:'300px'});io.observe(more)}
 armRollover()}

/* The day changes at local midnight: the screen re-draws then (and whenever the app comes back to the front), so a Dhikr done yesterday never shows as done today. */
function onDhikrPage(){return location.hash.startsWith('#knowledge/dhikr')&&!!document.querySelector('#dk')}
function armRollover(){
 clearTimeout(timer);const n=new Date(),next=new Date(n.getFullYear(),n.getMonth(),n.getDate()+1,0,0,1);
 timer=setTimeout(()=>{if(onDhikrPage()&&shownDay!==today())refresh();armRollover()},Math.min(next-n,2**31-1))}
function wake(){if(!document.hidden&&lib&&onDhikrPage()&&shownDay&&shownDay!==today())refresh()}

export function bindDhikr(){
 if(bound)return;bound=true;
 document.addEventListener('click',click);document.addEventListener('change',change);document.addEventListener('input',input);
 document.addEventListener('visibilitychange',wake);addEventListener('focus',wake);addEventListener('pageshow',wake)}
