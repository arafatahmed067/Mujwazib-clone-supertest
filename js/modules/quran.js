import{SURAHS,surah}from'../quran/surahs.js';
import{searchSurahs,formatTime}from'../quran/logic.js';
import{player,audio,onPlayer,select,go,toggle,pause,seek,restore,wire,setEdition,setOption,catalogueReady,available}from'../quran/player.js';
import{dl,keyOf,loadDownloads,onDownloads,download,cancel,remove,isDone,bytesUsed}from'../quran/downloads.js';
import{cat,known,reciterName,coverage,urlFor,loadCatalogue}from'../quran/catalogue.js';
import{openPicker,refreshPicker,closePicker}from'../quran/picker.js';
import{initMini,updateMini,disposeMini}from'../quran/mini.js';
import en from'../i18n/en.js';import bn from'../i18n/bn.js';
import{initReading,readBody,readClick,readInput,openMemorizeTab,openSurahPosition,setHifzListenHandler}from'../quran-reading/view.js';
/* Screen state only. Audio and downloads live in js/quran/. Repaints touch only what changed, so focus and typing survive. */
const ui={query:'',ctx:null,last:null,loadError:false,stop:null,mode:'listen'};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=(lang,n)=>Number(n).toLocaleString(lang==='bn'?'bn-BD':'en-GB',{useGrouping:false});
const mb=(bytes,lang)=>new Intl.NumberFormat(lang==='bn'?'bn-BD':'en-GB',{maximumFractionDigits:1}).format((Number(bytes)||0)/1048576)+' MB';
const typeKey=s=>s.type==='Makki'?'makki':'madani';

const ICON={play:'<path d="M8 5v14l11-7z"/>',pause:'<path d="M7 5h4v14H7zM13 5h4v14h-4z"/>',prev:'<path d="M6 5h2v14H6zM20 5v14L9 12z"/>',next:'<path d="M16 5h2v14h-2zM4 5l11 7-11 7z"/>',repeat:'<path d="M7 7h10v3l4-4-4-4v3H5v6h2zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2z"/>',auto:'<path d="M4 6h11v2H4zm0 5h11v2H4zm0 5h7v2H4zm13-4v8l5-4z"/>'};
const svg=n=>`<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;
const btn=(a,label,icon,extra='')=>`<button id="qr-${a}" class="qr-btn" data-qr="${a}" aria-label="${label}" title="${label}" ${extra}>${svg(icon)}</button>`;
const pct=()=>(player.duration?player.position/player.duration*100:0)+'%';
function statusText(t){const p=player;if(cat.state==='error')return t(cat.error);if(!p.edition)return t('loadingAudio');if(!available())return t('noAudio');
 if(p.status==='error')return t(p.error);if(p.status==='loading')return t('loadingAudio');if(p.status==='playing')return t('playing');if(p.status==='ended')return t('ended');
 return p.position>0?`${t('resumeAt')} ${formatTime(p.position)}`:t('readyToPlay')}
function reciters(t){return`<button id="qr-pick" class="qr-pick" data-qr="pick" aria-haspopup="dialog"><span><small>${t('reciter')}</small><b>${player.edition?esc(reciterName(player.edition)):t('loadingAudio')}</b></span><span aria-hidden="true">⌄</span></button>`}
const pickerData=()=>({t:T,state:cat.state,current:player.edition,items:Object.keys(cat.data).filter(e=>e.startsWith('ar.')&&coverage(e)===114).map(id=>({id,name:reciterName(id),ar:known(id)?.[2]??''})).sort((a,b)=>!!known(b.id)-!!known(a.id)||a.name.localeCompare(b.name))});
function pick(id){if(id===player.edition)return;const live=audio&&!audio.paused;setEdition(id);if(live)toast(`${T('switched')} ${reciterName(id)}`)}
function toast(text){const el=document.getElementById('toast');if(!el)return;el.textContent=text;setTimeout(()=>{if(el.textContent===text)el.textContent=''},4000)}
function net(){let el=document.getElementById('net');if(!el){el=document.createElement('p');el.id='net';el.setAttribute('role','status');document.body.append(el)}el.hidden=navigator.onLine;el.textContent=T('offlineBar')}
async function storage(){const e=await navigator.storage?.estimate?.().catch(()=>null),el=document.getElementById('qr-space');if(el&&e?.quota)el.textContent=`${T('storageUse')}: ${mb(e.usage,document.documentElement.lang)} / ${mb(e.quota,document.documentElement.lang)}`}
function dlBlock(t,lang,n){const ed=player.edition,k=keyOf(n,ed),d=dl.done.get(k),a=dl.active.get(k),f=dl.failed.get(k);
 if(d)return`<p class="qr-ok">✓ ${t('downloaded')} · ${mb(d.size,lang)} · ${num(lang,d.bitrate)} kbps</p><button id="qr-rm" data-qr="remove" data-key="${k}">${t('deleteDownload')}</button>`;
 if(a)return`<p role="status">${t('downloading')} <span id="qr-pct">${a.total?Math.floor(a.received*100/a.total)+'%':mb(a.received,lang)}</span></p><button id="qr-cancel" data-qr="cancel" data-key="${k}">${t('cancelDownload')}</button>`;
 return`${f?`<p class="qr-warn" role="alert">${t(f)}</p>`:''}<button id="qr-dlbtn" data-qr="download"${urlFor(n,ed)&&navigator.onLine?'':' disabled'}>↓ ${t(f?'retry':'download')}</button>`}
function playerBlock({t,lang}){const s=surah(player.selected),on=!!audio&&!audio.paused,d=player.duration;
 return`${reciters(t)}<div class="qr-hero"><p class="qr-ar" lang="ar" dir="rtl">${s.ar}</p><h2 id="qr-now" tabindex="-1">${num(lang,s.n)}. ${esc(s.tr)}</h2><p class="muted">${esc(s.en)} · ${num(lang,s.ayahs)} ${t('ayahs')} · ${t(typeKey(s))}</p><div class="qr-eq${on?' on':''}" aria-hidden="true">${'<i></i>'.repeat(17)}</div></div>
<p class="qr-status" role="status">${statusText(t)}</p>${cat.state==='error'?`<button data-qr="reload">${t('retry')}</button>`:''}
<input id="qr-range" class="qr-range" type="range" min="0" max="${d}" value="${Math.floor(player.position)}" style="--p:${pct()}" aria-label="${t('seekLabel')}"${d?'':' disabled'}><div class="qr-times"><span id="qr-time">${formatTime(player.position)}</span><span>${formatTime(d)}</span></div>
<div class="qr-transport">${btn('repeat',t('repeat'),'repeat',`aria-pressed="${player.repeat}"`)}${btn('prev',t('previous'),'prev',s.n>1?'':'disabled')}${btn('toggle',t(on?'pause':'play'),on?'pause':'play',available()?'':'disabled')}${btn('next',t('next'),'next',s.n<114?'':'disabled')}${btn('auto',t('autoplay'),'auto',`aria-pressed="${player.auto}"`)}</div>
<label class="qr-vol"><span>${t('volume')}</span><input id="qr-vol" class="qr-range" type="range" min="0" max="1" step="0.05" value="${player.volume}" style="--p:${player.volume*100}%"></label>
<div class="qr-speed" role="group" aria-label="Playback speed"><span>${lang==='bn'?'গতি':'Speed'}</span>${[0.75,1,1.25,1.5].map(sp=>`<button type="button" class="qr-spd-btn" data-qr="speed" data-speed="${sp}" aria-pressed="${(player.speed||1)===sp}">${sp}×</button>`).join('')}</div><div class="qr-dl">${dlBlock(t,lang,s.n)}</div>`}
function item(t,lang,s){return`<li><button id="qr-s-${s.n}" class="qr-item" data-qr="select" data-surah="${s.n}"${s.n===player.selected?' aria-current="true"':''}><span class="qr-no">${num(lang,s.n)}</span><span class="qr-names"><b>${esc(s.tr)}</b><small>${esc(s.en)} · ${num(lang,s.ayahs)} ${t('ayahs')} · ${t(typeKey(s))}</small></span><span class="qr-ar" lang="ar" dir="rtl">${s.ar}</span>${isDone(s.n,player.edition)?`<span class="qr-badge ok">${t('downloaded')}</span>`:''}</button></li>`}

function results(ctx){const{t,lang}=ctx,list=searchSurahs(SURAHS,ui.query);
 return`<p class="muted" id="qr-count">${num(lang,list.length)} / ${num(lang,114)} ${t('surahs')}</p>`+
  (list.length?`<ul class="qr-list">${list.map(s=>item(t,lang,s)).join('')}</ul>`:`<p class="qr-empty">${t('noResults')}</p>`)}

function manage({t,lang}){const list=[...dl.done].sort((a,b)=>a[1].surah-b[1].surah);
 return`<details id="qr-manage" class="qr-manage"><summary>${t('manageDownloads')} (${num(lang,list.length)})</summary><p class="muted">${t('used')}: ${mb(bytesUsed(),lang)}</p><p class="muted" id="qr-space"></p>${list.length?`<ul class="qr-dls">${list.map(([k,d])=>`<li><span>${num(lang,d.surah)}. ${esc(surah(d.surah).tr)} · ${esc(d.edition?reciterName(d.edition):t('legacy'))} · ${mb(d.size,lang)}</span><button data-qr="remove" data-key="${k}">${t('deleteDownload')}</button></li>`).join('')}</ul>`:`<p class="muted">${t('noDownloads')}</p>`}</details>`}
function modeBar(t){const r=ui.mode==='read';return`<div role="group" class="qr-modes" aria-label="${esc(t('quran'))}"><button id="qr-mode-read" class="qr-mode${r?' on':''}" data-qr="mode" data-mode="read" aria-pressed="${r}">${esc(t('readMode'))}</button><button id="qr-mode-listen" class="qr-mode${r?'':' on'}" data-qr="mode" data-mode="listen" aria-pressed="${!r}">${esc(t('listenMode'))}</button></div>`}
function body(ctx){const{t}=ctx;return`<h1>${t('quran')}</h1>${modeBar(t)}${ui.mode==='read'?readBody(ctx):listenBody(ctx)}`}
function listenBody(ctx){const{t}=ctx;return`${ui.loadError?`<p class="warn" role="alert">${t('quranLoadFail')}</p>`:''}<div class="qr-layout"><section class="qr-player" aria-label="${t('player')}">${playerBlock(ctx)}</section>
<section class="qr-browse"><h2>${t('allSurahs')}</h2><div class="qr-search"><input id="qr-search" type="search" value="${esc(ui.query)}" aria-label="${t('search')}" placeholder="${t('searchHint')}" autocomplete="off" enterkeyhint="search"><button id="qr-clear" data-qr="clear" aria-label="${t('clearSearch')}"${ui.query?'':' hidden'}>✕</button></div><div id="qr-results">${results(ctx)}</div></section></div>${manage(ctx)}`}
let lastQuranHash='';
function parseReadHash(h){const m=/^#quran\/read\/(\d{1,3})\/(\d{1,3})(?:\?(.*))?$/.exec(h||'');if(!m)return null;const s=Number(m[1]),a=Number(m[2]);if(!Number.isInteger(s)||s<1||s>114||!Number.isInteger(a)||a<1||a>286)return null;let as=null;if(m[3]){const p=new URLSearchParams(m[3]);const pr=p.get('as'),item=p.get('item'),qidx=p.get('qidx');if(/^(fajr|dhuhr|asr|maghrib|isha)$/.test(pr||'')&&(item==='ayat_al_kursi'||item==='three_quls')){as={prayer:pr,itemId:item,qidx:qidx!==null?Math.max(0,Math.min(2,Number(qidx)||0)):0}}}return{s,a,as};}
function syncQuranHash(){if(typeof location==='undefined')return;const h=location.hash;if(h==='#quran/memorize'){lastQuranHash=h;ui.mode='read';openMemorizeTab(false);return;}if(h==='#quran/listen/18'){if(h!==lastQuranHash){lastQuranHash=h;queueMicrotask(openKahfListen);}ui.mode='listen';return;}const pos=parseReadHash(h);if(pos&&h!==lastQuranHash){lastQuranHash=h;ui.mode='read';queueMicrotask(()=>openSurahPosition(pos.s,pos.a,pos.as));}else if(h==='#quran'){lastQuranHash=h;}else if(!h.startsWith('#quran')){lastQuranHash='';}}
function openKahfListen(){ui.mode='listen';select(18);paintAll();document.getElementById('qr-now')?.scrollIntoView({block:'center'});}
export function quranView(ctx){ui.ctx=ctx;syncQuranHash();return`<div id="qr-root">${body(ctx)}</div>`}
const T=k=>(document.documentElement.lang==='bn'?bn:en)[k]??k;
function paintAll(){updateMini();const root=document.getElementById('qr-root');if(!root||!ui.ctx)return;
 const focus=document.activeElement?.id,open=document.getElementById('qr-manage')?.open;root.innerHTML=body(ui.ctx);
 if(open)document.getElementById('qr-manage').open=true;if(focus)document.getElementById(focus)?.focus({preventScroll:true});storage();refreshPicker()}
function paintTime(){const tm=document.getElementById('qr-time'),r=document.getElementById('qr-range');if(tm)tm.textContent=formatTime(player.position);
 if(r){r.value=Math.floor(player.position);r.style.setProperty('--p',pct())}}
function onPlayerEvent(k){k==='time'?paintTime():paintAll()}
function onDownloadEvent(k){if(k!=='progress')return paintAll();const a=dl.active.get(keyOf(player.selected,player.edition)),p=document.getElementById('qr-pct');if(a&&p)p.textContent=a.total?Math.floor(a.received*100/a.total)+'%':''}
const reload=force=>loadCatalogue(catalogueReady,force);
function onClick(e){const b=e.target.closest('[data-qr]');if(!b)return;const a=b.dataset.qr;
 if(a==='mode'){ui.mode=b.dataset.mode==='read'?'read':'listen';paintAll()}
 else if(a==='pick')openPicker(pickerData,pick,()=>reload(true));
 else if(a==='clear'){const i=document.getElementById('qr-search');i.value='';onInput({target:i});i.focus()}
 else if(a==='select'){select(Number(b.dataset.surah),true);document.getElementById('qr-now')?.scrollIntoView({block:'center'})}
 else if(a==='toggle')toggle();else if(a==='prev')go(-1);else if(a==='next')go(1);
 else if(a==='repeat'||a==='auto')setOption(a,!player[a]);else if(a==='speed')setOption('speed',Number(b.dataset.speed)||1);else if(a==='reload')reload(true);
 else if(a==='download')download(player.selected,player.edition);else if(a==='cancel')cancel(b.dataset.key);
 else if(a==='remove'&&confirm(T('confirmDelete'))){if(player.loaded===b.dataset.key&&audio.paused)select(player.selected);remove(b.dataset.key)}}
function onInput({target:el}){if(el.id==='qr-search'){ui.query=el.value;const r=document.getElementById('qr-results');if(r)r.innerHTML=results(ui.ctx);document.getElementById('qr-clear').hidden=!ui.query}
 else if(el.id==='qr-range')seek(el.value);else if(el.id==='qr-vol'){setOption('volume',Number(el.value));el.style.setProperty('--p',el.value*100+'%')}}
export async function quranInit(){wire();initMini();onPlayer(onPlayerEvent);onDownloads(onDownloadEvent);
 document.addEventListener('click',onClick);document.addEventListener('input',onInput);document.addEventListener('click',readClick);document.addEventListener('input',readInput);initReading(paintAll);setHifzListenHandler((n)=>{ui.mode='listen';select(n);paintAll();document.getElementById('qr-now')?.scrollIntoView({block:'center'});});addEventListener('hashchange',()=>{closePicker();const h=location.hash;if(h==='#quran/memorize'){lastQuranHash=h;ui.mode='read';openMemorizeTab(true);}else if(h==='#quran/listen/18'){if(h!==lastQuranHash){lastQuranHash=h;openKahfListen();}}else{const pos=parseReadHash(h);if(pos&&h!==lastQuranHash){lastQuranHash=h;ui.mode='read';openSurahPosition(pos.s,pos.a,pos.as);}else if(h==='#quran'){lastQuranHash=h;}else if(!h.startsWith('#quran')){lastQuranHash='';}}});
 addEventListener('online',()=>{net();reload();if(player.error==='offlineNeedsNet'){player.status='idle';player.error=''}paintAll()});addEventListener('offline',()=>{net();paintAll()});net();
 try{await restore(await loadDownloads())}catch(e){console.warn(e);ui.loadError=true}
 reload()}
export function quranDispose(){pause();disposeMini()}
