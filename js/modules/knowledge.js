/* Islamic Knowledge area: Hadith reader with read tracking and daily goal, Dhikr (awaiting verified data), beneficial deeds, 99 Names.
   Verified text comes only from data/*.json, shown unchanged with its source. */
import{num}from'./salah.js';
import{iso,toDate}from'../services/tracker.js';
import{datasets,knowledgeLoad,knowledgeChange,knowledgeState,toggleFavorite,toggleDeed,isFavorite,matches,setHadithRead,isHadithRead}from'../services/knowledge.js';
import{progress,streaks,recent,dailyCount,nextUnread,splitByRead,DAILY_GOAL}from'../services/hadith-progress.js';
import{pulse}from'../services/motion.js';
import{setDhikrContext,dhikrEnsure,dhikrPage as dhikrView,dhikrAfterPaint,bindDhikr,dhikrCount}from'./dhikr-library.js';
let ctx=null,data=null,loading=false,loadError=false,route={page:'home'},query={hadith:'',read:'',deeds:'',names:''},category='all',reader=null,favOnly=false,deedTab='all';
const t=k=>ctx.t(k),isBn=()=>ctx?.lang==='bn',N=x=>num(ctx.lang,x);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
const ar=s=>`<p class="kn-ar" dir="rtl" lang="ar">${esc(s)}</p>`;
const STAR='<svg class="star" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 17l-5.4 2.9 1.1-6.1L3.2 9.6l6.1-.8z"/></svg>';
/* One favourite component for every section. The star has its own reserved box in the layout, never overlaps text,
   and fills in place (the SVG fill transitions), so the button never moves. Its look does not use the generic aria-pressed style. */
const fav=(g,id)=>{const on=isFavorite(knowledgeState(),g,id);return`<button type="button" class="kn-fav fav-btn" data-kn="fav" data-g="${g}" data-id="${esc(id)}" aria-pressed="${on}" aria-label="${t(on?'kn_unfav':'kn_fav')}" title="${t(on?'kn_unfav':'kn_fav')}">${STAR}</button>`};
const hadithById=id=>data.hadith.entries.find(h=>h.id===id);
const hadithIds=()=>data.hadith.entries.map(h=>h.id);
/* Routing. The location hash is the single source of truth: #knowledge, #knowledge/hadith, #knowledge/hadith/<id>, and so on.
   Browser Back/Forward, the Android back gesture and the in-app Back button all walk the same history entries. */
const PAGES=['hadith','read','deeds','names','dhikr'],WITH_ID=['hadith','deeds','dhikr'],SEG=/^[\w-]{1,80}$/;
export function parseKnowledgeHash(h=''){const[b,p,id]=String(h).replace(/^#/,'').split('/');
 if(b!=='knowledge'||!PAGES.includes(p))return{page:'home'};return WITH_ID.includes(p)&&id&&SEG.test(id)?{page:p,id}:{page:p}}
export const knowledgeHash=r=>'#knowledge'+(r.page&&r.page!=='home'?'/'+r.page+(r.id?'/'+r.id:''):'');
const baseOf=()=>location.hash.slice(1).split('/')[0]||'home';
let at=null;const memo=new Map();
function sync(){route=parseKnowledgeHash(location.hash);const c=knowledgeHash(route);
 if(baseOf()==='knowledge'&&c!==location.hash&&!(c==='#knowledge'&&location.hash==='#knowledge/'))history.replaceState(history.state,'',c);at=location.hash}
/* Reference shown in English when the source gave one, otherwise the Arabic attribution exactly as given. */
const refOf=h=>h?.reference||h?.attribution||'';
const hadithLabel=h=>isBn()?`${h.topicBn} · ${refOf(h)}`:`${h.topic} · ${refOf(h)}`;
const tabs=(group,value,options,action)=>`<div class="kn-tabs" role="group" aria-label="${t('kn_filter')}">${options.map(([v,label])=>`<button data-kn="${action}" data-v="${v}" aria-pressed="${value===v}">${label}</button>`).join('')}</div>`;

function home(){const names=data.names.entries.length,deeds=data.deeds.entries.length,hadith=data.hadith.entries.length,feat=hadithById('hdt-4560')??data.hadith.entries[0],readN=progress(knowledgeState(),iso(new Date()),hadithIds()).read;
 return`<p class="kn-intro">${t('kn_intro')}</p>
<ul class="kn-cards">
<li><button data-kn="go" data-p="hadith"><b>${t('kn_hadith')}</b><small>${t('kn_hadithDesc')}</small><em>${N(hadith)} ${t('kn_verifiedCount')}</em></button></li>
<li><button data-kn="go" data-p="read"><b>${t('kn_readTitle')}</b><small>${t('kn_readIntro')}</small><em>${N(readN)} ${t('kn_readStat').toLowerCase()}</em></button></li>
<li><button data-kn="go" data-p="dhikr"><b>${t('kn_dhikr')}</b><small>${t('kn_dhikrDesc')}</small><em>${dhikrCount()===null?t('dk_fromSource'):`${N(dhikrCount())} ${t('dk_entries')}`}</em></button></li>
<li><button data-kn="go" data-p="deeds"><b>${t('kn_deeds')}</b><small>${t('kn_deedsDesc')}</small><em>${N(deeds)} ${t('kn_verifiedCount')}</em></button></li>
<li><button data-kn="go" data-p="names"><b>${t('kn_names')}</b><small>${t('kn_namesDesc')}</small><em>${N(names)} ${t('kn_namesCount')}</em></button></li>
</ul>
${feat?`<section class="kn-feature"><h2>${t('kn_featured')}</h2><p>${esc(hadithLabel(feat))}</p><button data-kn="go" data-p="hadith" data-id="${feat.id}">${t('kn_read')}</button></section>`:''}`}

/* Daily goal, totals and the last seven days. Everything comes from hadith-progress.js and the knowledge record. */
function streakCard(){const k=knowledgeState(),today=iso(new Date()),p=progress(k,today,hadithIds()),s=streaks(k,today),week=recent(k,today,7),fmt=new Intl.DateTimeFormat(isBn()?'bn-BD':'en-GB',{weekday:'short'});
 const pct=Math.min(1,p.todayCount/DAILY_GOAL);
 return`<section class="kn-streak" aria-labelledby="kn-streak-h"><div class="kn-streak-top"><h2 id="kn-streak-h">${t('kn_dailyTitle')}</h2>
<p class="kn-goal"><b>${N(p.todayCount)} / ${N(DAILY_GOAL)}</b> ${t('kn_hadithToday')}</p></div>
<div class="kn-bar" role="progressbar" aria-label="${t('kn_dailyTitle')}" aria-valuemin="0" aria-valuemax="${DAILY_GOAL}" aria-valuenow="${Math.min(p.todayCount,DAILY_GOAL)}"><i style="--p:${pct}"></i></div>
<p class="kn-msg" role="status">${p.doneToday?`${t('kn_goalDone')} ${t('kn_goalBlessing')}`:t('kn_moreToGoal').replace('{n}',N(p.left))}</p>
<dl class="kn-stats"><div><dt>${t('kn_current')}</dt><dd>${N(s.current)}</dd></div><div><dt>${t('kn_longest')}</dt><dd>${N(s.longest)}</dd></div><div><dt>${t('kn_readStat')}</dt><dd>${N(p.read)} / ${N(p.total)}</dd></div><div><dt>${t('kn_unreadStat')}</dt><dd>${N(p.unread)}</dd></div><div><dt>${t('kn_donePct')}</dt><dd>${N(p.percent)}%</dd></div></dl>
<ol class="kn-week" aria-label="${t('kn_weekTitle')}">${week.map(w=>`<li class="${w.count>=DAILY_GOAL?'ok':''}"><i style="--p:${Math.min(1,w.count/DAILY_GOAL)}" aria-hidden="true"></i><span>${esc(fmt.format(toDate(w.day)))}</span><small><span class="sr">${N(w.count)} / ${N(DAILY_GOAL)}</span>${N(w.count)}</small></li>`).join('')}</ol></section>`}

const fmtN=(key,n)=>t(key).replace('{n}',N(n));
function hadithTools(){const k=knowledgeState(),ids=hadithIds(),nxt=nextUnread(k,ids),p=progress(k,iso(new Date()),ids);
 return`${streakCard()}<div class="kn-tools"><input id="kn-q" type="search" value="${esc(query.hadith)}" placeholder="${t('kn_search')}" aria-label="${t('kn_search')}">${nxt?`<button data-kn="next" data-id="${nxt}">${t('kn_nextUnread')}</button>`:''}</div>
<div class="kn-sections" role="group" aria-label="${t('kn_hadith')}"><span class="kn-sec on" aria-current="true">${fmtN('kn_listCount',p.unread)}</span><button class="kn-sec" data-kn="go" data-p="read">${t('kn_readSection')} <b>${N(p.read)}</b></button></div>`}
const hadithRow=(h,k,done)=>`<li class="kn-row"><button class="kn-main" data-kn="go" data-p="hadith" data-id="${h.id}"><span>${esc(isBn()?h.topicBn:h.topic)}</span><small>${esc(refOf(h))} · ${esc(h.gradeArabic??'')}</small></button>${done?`<b class="kn-done" title="${t('kn_read')}"><span aria-hidden="true">✓</span><span class="sr">${t('kn_read')}</span></b>`:''}${fav('hadith',h.id)}</li>`;
const searchFields=h=>[h.ar,h.en,h.bn,h.reference,h.attribution,h.referenceAr,h.topic,h.topicBn];
/* Main list: unread Hadith only, searched only within that list. */
function hadithItems(){const k=knowledgeState(),{unread}=splitByRead(k,data.hadith.entries),items=unread.filter(h=>matches(query.hadith,...searchFields(h)));
 if(!unread.length)return`<p class="kn-muted kn-empty">${t('kn_noneUnread')}</p><p><button data-kn="go" data-p="read">${t('kn_openReadList')}</button></p>`;
 return items.length?`<ul class="kn-list">${items.map(h=>hadithRow(h,k,false)).join('')}</ul>`:`<p class="kn-muted">${t('kn_noResults')}</p>`}
/* Read section: every Hadith marked as read, with its own search. Opening one shows the normal detail page, where it can be marked unread. */
function readItems(){const k=knowledgeState(),{read}=splitByRead(k,data.hadith.entries),items=read.filter(h=>matches(query.read,...searchFields(h)));
 if(!read.length)return`<p class="kn-muted kn-empty">${t('kn_noneRead')}</p>`;
 return items.length?`<ul class="kn-list">${items.map(h=>hadithRow(h,k,true)).join('')}</ul>`:`<p class="kn-muted">${t('kn_noResults')}</p>`}
function readPage(){const k=knowledgeState(),n=splitByRead(k,data.hadith.entries).read.length;
 return`<p class="kn-intro">${t('kn_readIntro')}</p><p class="kn-muted">${fmtN('kn_readCount',n)}</p><div class="kn-tools"><input id="kn-q" type="search" value="${esc(query.read)}" placeholder="${t('kn_searchRead')}" aria-label="${t('kn_searchRead')}"></div>
<div id="kn-list">${readItems()}</div>`}
function hadithList(){return`${hadithTools()}<div id="kn-list">${hadithItems()}</div>`}

function hadithDetail(id){const h=hadithById(id);if(!h)return`<p class="kn-muted">${t('kn_noResults')}</p>`;const lang=reader??ctx.lang,k=knowledgeState(),read=isHadithRead(k,h.id);
 const body=lang==='bn'?h.bn:h.en;const grade=lang==='bn'?h.gradeBn:h.grade;const expl=lang==='bn'?h.explanationBn:h.explanation;
 const nxt=nextUnread(k,hadithIds(),h.id);
 return`<article class="kn-detail"><h2>${esc(isBn()?h.topicBn:h.topic)}</h2>
${ar(h.ar)}
<div class="kn-seg" role="group" aria-label="${t('kn_translation')}"><button data-kn="lang" data-v="en" aria-pressed="${lang==='en'}">English</button><button data-kn="lang" data-v="bn" aria-pressed="${lang==='bn'}">বাংলা</button></div>
<blockquote class="kn-text" lang="${lang}">${esc(body)}</blockquote>
${expl?`<h3>${t('kn_explanation')}</h3><p class="kn-text" lang="${lang}">${esc(expl)}</p>`:''}
<dl class="kn-meta"><dt>${t('kn_grade')}</dt><dd><span class="kn-grade">${esc(grade)}</span> <small>${t('kn_gradeNote')}</small></dd>
${h.gradeArabic?`<dt>${t('kn_gradeAr')}</dt><dd dir="rtl" lang="ar">${esc(h.gradeArabic)}</dd>`:''}
${h.attribution?`<dt>${t('kn_attribution')}</dt><dd dir="rtl" lang="ar">${esc(h.attribution)}</dd>`:''}
${h.reference?`<dt>${t('kn_reference')}</dt><dd>${esc(h.reference)}</dd>`:''}
${h.collection?`<dt>${t('kn_collection')}</dt><dd>${esc(h.collection)}</dd>`:''}
${h.takhrij?`<dt>${t('kn_takhrij')}</dt><dd>${esc(h.takhrij)}</dd>`:''}</dl>
${h.referenceAr?`<details class="kn-note"><summary>${t('kn_refAr')}</summary><p class="kn-ar kn-refar" dir="rtl" lang="ar">${esc(h.referenceAr)}</p></details>`:''}
<p class="kn-source">${t('kn_publisher')}: <a href="${esc(h.sourceUrl)}" target="_blank" rel="noopener">HadeethEnc.com</a>. ${t('kn_unchanged')} ${t('kn_versionNote')} ${t('kn_accessed')}: ${esc(data.hadith.dataset.lastVerified)}.</p>
<div class="kn-acts">${fav('hadith',h.id)}<button data-kn="read" data-id="${h.id}" aria-pressed="${read}" class="kn-read">${t(read?'kn_markUnread':'kn_markRead')}</button>${nxt&&nxt!==h.id?`<button data-kn="go" data-p="hadith" data-id="${nxt}">${t('kn_nextUnread')}</button>`:''}<button data-kn="copy" data-id="${h.id}">${t('kn_copy')}</button></div></article>`}

/* 0.15.0: the Daily Dhikr library lives in dhikr-library.js. */
function dhikrPage(){return dhikrView(route)}

function deedFilters(){const cats=[...new Set(data.deeds.entries.map(d=>isBn()?d.categoryBn:d.category))];
 return`${tabs('deed',deedTab,[['all',t('kn_tabAll')],['pending',t('kn_tabPending')],['done',t('kn_tabDone')],['fav',t('kn_favOnly')]],'dtab')}<div class="kn-chips" role="group" aria-label="${t('kn_category')}">${['all',...cats].map(c=>`<button data-kn="cat" data-v="${esc(c)}" aria-pressed="${category===c}">${c==='all'?t('kn_all'):esc(c)}</button>`).join('')}</div>`}
function deedList(){const k=knowledgeState();const items=data.deeds.entries.filter(d=>(category==='all'||category===(isBn()?d.categoryBn:d.category))
  &&(deedTab==='all'||(deedTab==='done')===!!k.deedsDone[d.id]||(deedTab==='pending'&&!k.deedsDone[d.id])||(deedTab==='fav'&&isFavorite(k,'deeds',d.id))));
 const doneCount=data.deeds.entries.filter(d=>k.deedsDone[d.id]).length;
 return`<p class="kn-muted">${N(doneCount)} / ${N(data.deeds.entries.length)} ${t('kn_deedsDoneOf')}</p>${deedFilters()}<ul class="kn-list">${items.map(d=>`<li class="kn-row"><button class="kn-main" data-kn="go" data-p="deeds" data-id="${d.id}"><span>${esc(isBn()?d.titleBn:d.title)}</span><small>${esc(isBn()?d.categoryBn:d.category)} · ${esc(refOf(hadithById(d.hadithId)))}</small></button>${k.deedsDone[d.id]?`<b class="kn-done" title="${t('kn_done')}"><span aria-hidden="true">✓</span><span class="sr">${t('kn_done')}</span></b>`:''}${fav('deeds',d.id)}</li>`).join('')}</ul>${items.length?'':`<p class="kn-muted">${t('kn_noResults')}</p>`}`}
/* The source is the Hadith the deed names in hadithId, never a search result or a similar Hadith. If it is missing from the data, the problem is shown instead. */
function deedDetail(id){const d=data.deeds.entries.find(x=>x.id===id);if(!d)return`<p class="kn-muted">${t('kn_noResults')}</p>`;const h=hadithById(d.hadithId),done=!!knowledgeState().deedsDone[d.id];
 const source=h?`<section class="kn-src" aria-labelledby="kn-src-h"><h3 id="kn-src-h">${t('kn_deedHadith')}</h3><p><b>${esc(refOf(h))}</b> · ${esc(isBn()?h.gradeBn:h.grade)}</p><button class="kn-seesrc" data-kn="go" data-p="hadith" data-id="${h.id}">${t('kn_seeSource')}</button></section>`:`<p class="kn-warn" role="alert">${t('kn_sourceMissing')}</p>`;
 return`<article class="kn-detail"><h2>${esc(isBn()?d.titleBn:d.title)}</h2><section aria-labelledby="kn-ex-h"><h3 id="kn-ex-h">${t('kn_deedExplain')}</h3><p class="kn-text">${esc(isBn()?d.explanationBn:d.explanation)}</p><p class="kn-muted">${t('kn_editorial')}</p></section>
${source}<p class="kn-muted">${t('kn_deedNote')}</p>
<div class="kn-acts"><button data-kn="done" data-id="${d.id}" aria-pressed="${done}">${t(done?'kn_undone':'kn_done')}</button>${fav('deeds',d.id)}</div></article>`}

/* 99 Names: one card per name, shown exactly as supplied. Arabic first, then pronunciation and meaning in both languages. */
const nameCard=n=>`<li class="kn-name"><div class="kn-namehead"><span class="kn-no" aria-label="${t('kn_nameNo')} ${esc(n.no)}">${N(n.no)}</span>${fav('names',n.id)}</div>
<p class="kn-ar" dir="rtl" lang="ar">${esc(n.arabic)}</p>
<b lang="en">${esc(n.en)}</b><small class="kn-bn" lang="bn">${esc(n.bn)}</small>
<span class="kn-mean" lang="en">${esc(n.meaningEn)}</span><span class="kn-mean kn-bn" lang="bn">${esc(n.meaningBn)}</span></li>`;
function nameItems(){const q=query.names;
 const items=data.names.entries.filter(n=>(!favOnly||isFavorite(knowledgeState(),'names',n.id))&&matches(q,n.arabic,n.en,n.bn,n.meaningEn,n.meaningBn,String(n.no)));
 return items.length?`<ul class="kn-names">${items.map(nameCard).join('')}</ul>`:`<p class="kn-muted">${favOnly?t('kn_noFavNames'):t('kn_noResults')}</p>`}
function nameList(){const m=data.names;
 return`<div class="kn-tools"><input id="kn-q" type="search" value="${esc(query.names)}" placeholder="${t('kn_searchNames')}" aria-label="${t('kn_searchNames')}"></div>
<div class="kn-chips" role="group"><button data-kn="favonly" aria-pressed="${favOnly}">${t('kn_favOnly')}</button></div>
<p class="kn-muted">${t('kn_namesIntro')}</p><div id="kn-list">${nameItems()}</div>
<details class="kn-note"><summary>${t('kn_method')}</summary><p>${esc(m.title)}</p><p>${esc(m.note)}</p><ul>${(m.sources??[]).map(s=>`<li><a href="${esc(s)}" target="_blank" rel="noopener">${esc(s)}</a></li>`).join('')}</ul><p class="kn-muted">${t('kn_namesSourceNote')}</p></details>`}

function page(){if(route.page==='dhikr')return dhikrPage();if(loadError)return`<p class="kn-warn">${t('kn_dataError')}</p>`;if(!data)return`<p class="kn-muted">${t('kn_loading')}</p>`;
 const p=route.page;if(p==='hadith')return route.id?hadithDetail(route.id):hadithList();if(p==='read')return readPage();if(p==='deeds')return route.id?deedDetail(route.id):deedList();
 if(p==='names')return nameList();if(p==='dhikr')return dhikrPage();return home()}
const head=()=>route.page==='home'&&!route.id?`<h1 tabindex="-1">${t('knowledge')}</h1>`:`<div class="kn-head"><button class="back" data-kn="back">${t('kn_back')}</button><h1 tabindex="-1">${t(route.page==='hadith'?'kn_hadith':route.page==='read'?'kn_readTitle':route.page==='deeds'?'kn_deeds':route.page==='names'?'kn_names':'kn_dhikr')}</h1></div>`;
const shell=()=>`<div id="kn">${head()}<div id="kn-body">${page()}</div></div>`;
const titleOf=()=>t(route.page==='home'?'knowledge':route.page==='hadith'?'kn_hadith':route.page==='read'?'kn_readTitle':route.page==='deeds'?'kn_deeds':route.page==='names'?'kn_names':'kn_dhikr');
const paint=swap=>{const el=document.querySelector('#kn');if(!el)return;el.outerHTML=shell();if(route.page==='dhikr')dhikrAfterPaint();
 if(baseOf()==='knowledge'&&ctx)document.title=`${titleOf()} | MUWAZIB`;
 if(swap===true)document.querySelector('#kn-body')?.classList.add('kn-swap')};
/* Moves between Knowledge pages. A new history entry is added only when the address really changes, so repeated taps never stack duplicates. */
function open(r){const h=knowledgeHash(r);if(h===location.hash)return;memo.set(location.hash,scrollY);
 history.pushState({kn:(history.state?.kn||0)+1},'',h);sync();paint(true);scrollTo(0,0);focusHead()}
/* Back: step through real history when this tab got here from another Knowledge page; otherwise (direct link, refresh) go up one level. */
function back(){if((history.state?.kn||0)>0){history.back();return}
 const up=route.id?{page:route.page}:{page:'home'};history.replaceState(history.state,'',knowledgeHash(up));sync();paint(true);scrollTo(0,0);focusHead()}
const focusHead=()=>document.querySelector('#kn h1')?.focus({preventScroll:true});
function traverse(){if(baseOf()!=='knowledge'){at=null;return}if(at===location.hash)return;
 const y=memo.get(location.hash)??0;sync();paint(true);scrollTo(0,y);focusHead()}
function notify(k){const el=document.querySelector('#toast');if(!el)return;el.textContent=typeof k==='string'&&k.includes('{')?k:t(k);setTimeout(()=>{if(el.textContent===(typeof k==='string'&&k.includes('{')?k:t(k)))el.textContent=''},3000)}

async function ensure(){if(data||loading)return;loading=true;try{data=await datasets()}catch(e){console.warn(e);loadError=true}loading=false;paint()}

/* Marking a Hadith read or unread. The toast says whether the daily goal was just completed. */
function markRead(id){const day=iso(new Date()),before=dailyCount(knowledgeState(),day);
 knowledgeChange(k=>setHadithRead(k,id,day)).then(k=>{const after=dailyCount(k,day);paint();
  notify(after>=DAILY_GOAL&&before<DAILY_GOAL?'kn_goalDone':isHadithRead(k,id)?'kn_marked':'kn_unmarked')},()=>notify('kn_saveFail'))}

function click(e){const el=e.target.closest?.('#kn [data-kn]');if(!el||!data)return;const a=el.dataset.kn;
 if(a==='go'){open({page:el.dataset.p,id:el.dataset.id});return}
 if(a==='next'){open({page:'hadith',id:el.dataset.id});return}
 if(a==='back'){back();return}
 if(a==='lang'){reader=el.dataset.v;paint();return}
 if(a==='cat'){category=el.dataset.v;paint();return}
 if(a==='dtab'){deedTab=el.dataset.v;paint();return}
 if(a==='favonly'){favOnly=!favOnly;paint();return}
 if(a==='read'){markRead(el.dataset.id);return}
 if(a==='fav'){const{g,id}=el.dataset;knowledgeChange(k=>toggleFavorite(k,g,id)).then(k=>{
   /* Update every star for this item in place, so the fill transitions and nothing moves or loses focus. */
   const on=isFavorite(k,g,id);for(const b of document.querySelectorAll(`#kn .kn-fav[data-g="${g}"]`))if(b.dataset.id===id){b.setAttribute('aria-pressed',String(on));const l=t(on?'kn_unfav':'kn_fav');b.setAttribute('aria-label',l);b.title=l;if(b===el)pulse(b)}
   if(g==='names'&&favOnly)paint()},()=>notify('kn_saveFail'));return}
 if(a==='done'){knowledgeChange(k=>toggleDeed(k,el.dataset.id,iso(new Date()))).then(paint,()=>notify('kn_saveFail'));return}
 if(a==='copy'){const h=hadithById(el.dataset.id);const text=`${h.ar}\n\n${(reader??ctx.lang)==='bn'?h.bn:h.en}\n\n${refOf(h)} (${h.gradeArabic??h.grade}). ${t('kn_publisher')}: HadeethEnc.com`;
  navigator.clipboard?.writeText(text).then(()=>notify('kn_copied'),()=>notify('kn_copyFail'));return}}
function input(e){if(e.target.id!=='kn-q')return;const p=route.page;query[p]=e.target.value;const list=document.querySelector('#kn-list');if(!list)return;
 list.innerHTML=p==='hadith'?hadithItems():p==='read'?readItems():nameItems()}

export const knowledgeView=c=>{ctx={...c};setDhikrContext(ctx);sync();ensure();dhikrEnsure(()=>{if(baseOf()==='knowledge'&&(route.page==='home'||route.page==='dhikr'))paint()});return`<div id="kn-root">${shell()}</div>`};
let bound=false;
export async function knowledgeInit(){if(!bound){bound=true;bindDhikr();document.addEventListener('click',click);document.addEventListener('input',input);addEventListener('hashchange',traverse);
  try{history.scrollRestoration='manual'}catch{}
  addEventListener('scroll',()=>{if(at)memo.set(at,scrollY)},{passive:true})}
 await knowledgeLoad().catch(e=>console.warn(e))}
