import{SURAHS,surah}from'../quran/surahs.js';
import{searchSurahs}from'../quran/logic.js';
import{loadSurah}from'./store.js';
/* Reader state only. Audio state lives in js/quran/ and is never touched from here.
   Layout: a sticky header (navigation, title, text sizes) above one continuous list of Ayahs.
   The search box updates only the results list, so typing never loses focus or the caret. */
const STEPS={ar:['1.3rem','1.6rem','1.95rem','2.3rem','2.7rem'],bn:['0.95rem','1.05rem','1.15rem','1.3rem','1.45rem']};
const reader={query:'',surah:null,status:'idle',error:'',verses:null,ar:2,bn:1,ctrl:null};
let repaint=()=>{},lastCtx=null;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=(lang,n)=>Number(n).toLocaleString(lang==='bn'?'bn-BD':'en-GB',{useGrouping:false});
const typeKey=s=>s.type==='Makki'?'makki':'madani';

export function initReading(paint){repaint=paint}

/* Scroll the reader's top (with its sticky header) into view. */
function toTop(){document.getElementById('rd-wrap')?.scrollIntoView({block:'start'})}

function resultsHtml({t,lang}){
 const list=searchSurahs(SURAHS,reader.query);
 return`<p class="muted rd-count">${num(lang,list.length)} / ${num(lang,114)} ${esc(t('surahs'))}</p>`+
  (list.length?`<ul class="qr-list">${list.map(s=>`<li><button class="qr-item" data-rd="open" data-surah="${s.n}"><span class="qr-no">${num(lang,s.n)}</span><span class="qr-names"><b>${esc(s.tr)}</b><small>${esc(s.en)} · ${num(lang,s.ayahs)} ${esc(t('ayahs'))} · ${esc(t(typeKey(s)))}</small></span><span class="qr-ar" lang="ar" dir="rtl">${s.ar}</span></button></li>`).join('')}</ul>`:`<p class="qr-empty">${esc(t('noResults'))}</p>`);
}

function indexBody(ctx){
 lastCtx=ctx;const{t}=ctx;
 return`<div class="rd" id="rd-wrap">`+
  `<div class="qr-search"><input id="rd-search" type="search" value="${esc(reader.query)}" aria-label="${esc(t('search'))}" placeholder="${esc(t('searchHint'))}" autocomplete="off" enterkeyhint="search"></div>`+
  `<div id="rd-results">${resultsHtml(ctx)}</div>`+
  `<p class="muted rd-hint">${esc(t('readHint'))}</p></div>`;
}

const sizeControl=(t,kind,label)=>{const i=reader[kind],max=STEPS[kind].length-1;
 return`<div class="rd-size" role="group" aria-label="${esc(t(label))}"><span>${esc(t(label))}</span>`+
  `<button id="rd-f-${kind}-dn" data-rd="font" data-kind="${kind}" data-step="-1" aria-label="${esc(t('readSmaller'))}: ${esc(t(label))}"${i===0?' disabled':''}>A−</button>`+
  `<button id="rd-f-${kind}-up" data-rd="font" data-kind="${kind}" data-step="1" aria-label="${esc(t('readLarger'))}: ${esc(t(label))}"${i===max?' disabled':''}>A+</button></div>`};

function header(ctx,n,s){
 const{t,lang}=ctx;
 return`<header class="rd-bar">`+
  `<div class="rd-bar-row"><button id="rd-back" class="rd-btn" data-rd="index" aria-label="${esc(t('readBack'))}">←<span class="rd-back-text"> ${esc(t('readBack'))}</span></button>`+
  `<h2 class="rd-bar-title">${num(lang,n)}. ${esc(s.tr)}</h2>`+
  `<div class="rd-pn" role="group" aria-label="${esc(t('readPrev'))}"><button id="rd-prev" class="rd-btn" data-rd="go" data-step="-1"${n<=1?' disabled':''} aria-label="${esc(t('readPrev'))}">‹</button>`+
  `<button id="rd-next" class="rd-btn" data-rd="go" data-step="1"${n>=114?' disabled':''} aria-label="${esc(t('readNext'))}">›</button></div></div>`+
  `<div class="rd-sizes">${sizeControl(t,'ar','readArabic')}${sizeControl(t,'bn','readBangla')}</div></header>`+
  `<div class="rd-intro"><p class="qr-ar rd-title-ar" lang="ar" dir="rtl">${s.ar}</p>`+
  `<p class="muted">${esc(s.en)} · ${num(lang,s.ayahs)} ${esc(t('ayahs'))} · ${esc(t(typeKey(s)))}</p></div>`;
}

function surahBody(ctx){
 const{t,lang}=ctx,n=reader.surah,s=surah(n);
 let main='';
 if(reader.status==='loading')main=`<p class="rd-status" role="status">${esc(t('readLoading'))}</p>`;
 else if(reader.status==='error')main=`<div class="rd-error" role="alert"><p>${esc(t(reader.error))}</p><button id="rd-retry" class="rd-btn" data-rd="retry">${esc(t('retry'))}</button></div>`;
 else if(reader.status==='ok')main=`<ol class="rd-ayahs" style="--ar:${STEPS.ar[reader.ar]};--bn:${STEPS.bn[reader.bn]}">`+
  reader.verses.map(v=>`<li class="rd-ayah" id="ayah-${v.ayah}"><span class="rd-no">${num(lang,v.ayah)}</span><p class="rd-ar qr-ar" lang="ar" dir="rtl">${esc(v.arabic)}</p><p class="rd-bn" lang="bn">${esc(v.bangla)}</p></li>`).join('')+`</ol>`+
  `<div role="group" class="rd-pn rd-end" aria-label="${esc(t('readPrev'))}"><button class="rd-btn" data-rd="go" data-step="-1"${n<=1?' disabled':''}>‹ ${esc(t('readPrev'))}</button><button class="rd-btn" data-rd="go" data-step="1"${n>=114?' disabled':''}>${esc(t('readNext'))} ›</button></div>`+
  `<p class="rd-credit">${esc(t('readCredit'))}</p>`;
 return`<div class="rd" id="rd-wrap">${header(ctx,n,s)}${main}</div>`;
}

export function readBody(ctx){lastCtx=ctx;return reader.surah?surahBody(ctx):indexBody(ctx)}

function errorKey(err){
 if(typeof navigator!=='undefined'&&navigator.onLine===false)return'readOffline';
 return String(err?.message||'').startsWith('invalid:')?'readInvalid':'readNetwork';
}

async function openSurah(n){
 if(!Number.isInteger(n)||n<1||n>114)return;
 reader.ctrl?.abort();
 const c=new AbortController();reader.ctrl=c;
 Object.assign(reader,{surah:n,status:'loading',error:'',verses:null});
 repaint();toTop();
 try{
  const verses=await loadSurah(n,c.signal);
  if(reader.surah!==n||c.signal.aborted)return;
  Object.assign(reader,{verses,status:'ok'});
 }catch(err){
  if(c.signal.aborted||reader.surah!==n)return;
  Object.assign(reader,{status:'error',error:errorKey(err)});
 }
 repaint();
}

/* Click routing for data-rd. quran.js calls this from its existing document listener. */
export function readClick(e){
 const b=e.target.closest('[data-rd]');if(!b||b.disabled)return;
 const a=b.dataset.rd;
 if(a==='open')openSurah(Number(b.dataset.surah));
 else if(a==='go'&&reader.surah)openSurah(reader.surah+Number(b.dataset.step));
 else if(a==='retry'&&reader.surah)openSurah(reader.surah);
 else if(a==='index'){reader.ctrl?.abort();Object.assign(reader,{surah:null,status:'idle',verses:null,error:''});repaint();toTop()}
 else if(a==='font'){const k=b.dataset.kind,max=STEPS[k].length-1;reader[k]=Math.min(max,Math.max(0,reader[k]+Number(b.dataset.step)));repaint()}
}

/* Typing updates only the results list, so the input keeps focus and caret position. */
export function readInput(e){
 if(e.target.id!=='rd-search')return;
 reader.query=e.target.value;
 const box=document.getElementById('rd-results');
 if(box&&lastCtx)box.innerHTML=resultsHtml(lastCtx);
}
