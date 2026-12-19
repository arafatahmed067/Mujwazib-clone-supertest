import{DEFAULTS}from'./config.js';
import{readAll,writeSettings,writePrayer,restore,STORE_NAMES}from'./services/database.js';
import{createBackup,parseBackup}from'./services/backup.js';
import{applyTheme}from'./services/theme.js';
import{apply,iso,PRAYERS}from'./services/tracker.js';
import{pwa,startPwa,install,update,setAutoUpdateEnabled,triggerUpdateCheck,hardRefreshApp}from'./services/pwa.js';
import{icon,mark}from'./modules/icons.js';
import{createRegistry}from'./core/registry.js';
import{modules}from'./modules/index.js';
import{tasbihLoad}from'./modules/tasbih.js';
import{knowledgeLoad}from'./services/knowledge.js';
import{enter as motionEnter,stagger}from'./services/motion.js';import{syncNavLens,syncSegmentedLenses,initLensListeners}from'./services/lens.js';
import en from'./i18n/en.js';import bn from'./i18n/bn.js';
let records=[],date=null,month=null,state={...DEFAULTS},previous=null,used='',timer,chain=Promise.resolve(),loaded=false,persisted=false,broken=false;
const channel=self.BroadcastChannel?new BroadcastChannel('muwazib'):null;
/* Database work is queued, so a quick second tap waits instead of being dropped. */
const serial=f=>chain=chain.then(f,f);
async function load(){const d=await readAll();state={...DEFAULTS,...d.settings};previous=d.previous;records=d.records;await tasbihLoad().catch(e=>console.warn(e));await knowledgeLoad().catch(e=>console.warn(e))}
const registry=createRegistry(modules,STORE_NAMES);
const $=s=>document.querySelector(s);
const t=k=>({en,bn})[state.language][k]??en[k]??k;
const toast=k=>{clearTimeout(timer);$('#toast').textContent=t(k);timer=setTimeout(()=>$('#toast').textContent='',4500)};
/* Only the first hash segment picks the screen. Anything after it (for example #knowledge/hadith/hdt-4560) belongs to that screen. */
const route=()=>location.hash.slice(1).split('/')[0]||'home';
/* 0.14.0: Video Tutorial was merged into Activities. Old links and bookmarks land on Activities. */
const LEGACY={tutorials:'activities'};
const fixLegacy=()=>{const b=route();if(LEGACY[b])history.replaceState(history.state,'',`#${LEGACY[b]}`)};
fixLegacy();
/* Areas that handle their own moves between pages (Knowledge, Activities). The shell does not repaint for those. */
const SELF=['knowledge','activities'];
let shown=null;
const link=(id,p,extra='')=>`<a class="${extra}" href="#${id}"${id===p?' aria-current="page"':''}>${icon(id)}<span>${t(id)}</span></a>`;
function render(){const p=route(),focus=document.activeElement?.id,root=document.documentElement;
 applyTheme(state.theme,loaded,state.style,state.calm);root.lang=state.language;
 
 $('.skip').textContent=t('skip');$('#nav').setAttribute('aria-label',t('nav'));
 $('#nav').innerHTML=`<a class="brand" href="#home">${mark}MUWAZIB</a>${link('home',p)}${registry.areas().includes('salah')?link('salah',p):''}${registry.areas().includes('quran')?link('quran',p):''}${link('explore',p,'mobile')}${link('settings',p)}<p class="group">${t('areas')}</p>${registry.areas().filter(i=>i!=='salah'&&i!=='quran').map(i=>link(i,p,'desk')).join('')}`;
 const ctx={t,state,previous,used,pwa,persisted,records,date,month,lang:state.language},back=`<p><a class="back" href="#home">${t('back')}</a></p>`;
 const view=registry.view(p),opened=[...document.querySelectorAll('details')].map(x=>[x.id,x.open]);
 try{$('#main').innerHTML=view?view(ctx):`<h1>${t('missing')}</h1>${back}`}catch(e){console.warn(e);$('#main').innerHTML=`<h1>${t('fail')}</h1>${back}`}
 document.title=`${t(view?p:'missing')} | MUWAZIB`;
 if(pwa.waiting)$('#main').insertAdjacentHTML('afterbegin',`<p class="warn">${t('newVersion')} <button id="update">${t('update')}</button></p>`);
 if(broken)$('#main').insertAdjacentHTML('afterbegin',`<p class="warn" role="alert">${t('noStore')}</p>`);
 for(const[id,o]of opened){const x=document.getElementById(id);if(x)x.open=o}
 shown=p;
 if(focus)document.getElementById(focus)?.focus();requestAnimationFrame(()=>{syncNavLens($('#nav'),loaded);syncSegmentedLenses($('#main'),loaded);document.querySelectorAll('.areas,.wr-grid,#kn .kn-cards,.lp-cards').forEach(el=>stagger(el,':scope > *',10))})}
/* One write at a time; the screen changes only after the write commits. */
const commit=(values,message)=>serial(async()=>{
 try{await writeSettings(values);const{previous:p,...s}=values;Object.assign(state,s);if(p!==undefined)previous=p;broken=false;channel?.postMessage('changed');render();toast(message)}catch{toast('fail')}})
const current=()=>({theme:state.theme,style:state.style,language:state.language,palette:state.palette,calm:state.calm});
const save=(work,message)=>serial(async()=>{try{await work();await load();broken=false;channel?.postMessage('changed');render();toast(message)}catch{toast('fail')}});
function mark_(b){const{prayer,act,date:day=date??iso(new Date())}=b.dataset,id=`${day}:${prayer}`,old=records.find(r=>r.id===id);
 const same=old&&(old.fulfillmentType===act||(act==='missed'&&old.status==='missed'));
 if(old?.status==='fulfilled'&&!confirm(t('confirmChange')))return;
 save(()=>writePrayer(id,r=>apply(r,day,prayer,same?'pending':act)),'saved')}
const actions={
 async export(){try{const tasbih=await tasbihLoad(),knowledge=await knowledgeLoad();const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(createBackup(state,records,tasbih,knowledge),null,2)],{type:'application/json'}));a.download=`muwazib-backup-${new Date().toISOString().slice(0,10)}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);toast('exported')}catch{toast('exportFail')}},
 async persist(){persisted=await navigator.storage?.persist?.()??false;render();if(!persisted)toast('refused')},
 defaults(){commit({theme:DEFAULTS.theme,style:DEFAULTS.style,palette:DEFAULTS.palette,calm:DEFAULTS.calm},'saved')},
 rest(){const day=date??iso(new Date());if(!confirm(t('confirmRest')))return;
  save(async()=>{for(const p of PRAYERS){const id=`${day}:${p}`,old=records.find(r=>r.id===id);if(!old||old.status==='pending')await writePrayer(id,r=>apply(r,day,p,'missed'))}},'saved')},
 pick(){$('#import').click()},
 undo(){if(!previous?.theme)return;const{records:r,...s}=previous;save(()=>restore(s,r,null),'restored')},
 async install(){try{toast(await install()==='accepted'?'installed':'dismissed')}catch{toast('installFail')}render()},
 update(b){b.disabled=true;update(()=>{b.disabled=false;toast('updateFail')})},'check-update-btn':async(b)=>{const s=$('#upd-status');b.disabled=true;if(s)s.textContent=t('checkingUpdate');const found=await triggerUpdateCheck();if(found){if(s)s.textContent=t('updateFound');if(pwa.waiting)pwa.waiting.postMessage('skip');setTimeout(()=>hardRefreshApp(),600);}else{if(s)s.textContent=t('updateFound');await hardRefreshApp();}}};
document.addEventListener('click',e=>{if(e.target.closest('.skip')){e.preventDefault();$('#main').focus();return}
 const b=e.target.closest('button');if(!b)return;const{theme,style,language,palette,day,month:mo,act}=b.dataset;
 if(act){mark_(b);return}if(day){date=day;month=null;if(location.hash!=='#salah')location.hash='salah';else render();return}
 if(mo){month=mo;render();return}if(palette){commit({palette},'saved');return}if(style){commit({style},'saved');return}
 if(theme)commit({theme},'saved');else if(language)commit({language},'saved');else actions[b.id]?.(b)});
document.addEventListener('change',async e=>{const input=e.target;if(input.id==='auto-update-toggle'){setAutoUpdateEnabled(!!input.checked);toast('saved');return}if(input.id==='calm-orb'){commit({calm:!!input.checked},'saved');return}if(input.id==='pick-day'){if(input.value&&input.value<=iso(new Date())){date=input.value;month=null;render()}return}if(input.id!=='import')return;const f=input.files[0];input.value='';if(!f)return;
 try{if(f.size>2e7)throw new Error('badData');const b=parseBackup(await f.text());if(confirm(t('confirm')))await save(async()=>restore({style:DEFAULTS.style,calm:DEFAULTS.calm,...b.settings,...(b.tasbih?{tasbih:b.tasbih}:{}),...(b.knowledge?{knowledge:b.knowledge}:{})},b.records,{...current(),records:b.records?records:null,...(b.tasbih?{tasbih:await tasbihLoad()}:{}),...(b.knowledge?{knowledge:await knowledgeLoad()}:{})}),'restored')}
 catch(x){toast(en[x.message]?x.message:'fail')}});
/* Screen changes use the shared motion system (services/motion.js): forward moves up into place, going back moves down into place.
   Reduced-motion is handled inside motion.js. */
let direction='forward';
if(self.navigation?.addEventListener)navigation.addEventListener('navigate',e=>{direction=e.navigationType==='traverse'?'back':'forward'});
/* Moves inside Knowledge and Activities are handled by those screens, so only a change of section repaints everything. */
addEventListener('hashchange',()=>{fixLegacy();if(SELF.includes(route())&&shown===route()){requestAnimationFrame(()=>syncSegmentedLenses($('#main'),true));return;}if(route()!=='salah'){date=null;month=null}render();scrollTo(0,0);$('#main').focus({preventScroll:true});motionEnter($('#main'),direction);direction='forward'});initLensListeners();
try{await serial(load);loaded=true;render()}catch{broken=true;render()}
channel?.addEventListener('message',()=>serial(load).then(render).catch(()=>toast('fail')));
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!document.querySelector('iframe'))render()});
startPwa(render);
await registry.start();render();
navigator.storage?.persisted?.().then(v=>{persisted=v;render()});
navigator.serviceWorker?.ready.then(()=>{pwa.ready=true;render()});
navigator.storage?.estimate?.().then(e=>{used=Math.ceil(e.usage/1024)+' KB';render()}).catch(()=>{});
