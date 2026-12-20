import{DEFAULTS}from'./config.js';
import{readAll,writeSettings,writePrayer,restore,STORE_NAMES}from'./services/database.js';
import{createBackup,parseBackup}from'./services/backup.js';
import{USER_DATA_KEYS,collectUserData,restoreUserData,findAbsentUserDataKeys,removeUserDataKeys}from'./services/user-data.js';
import{loadHomePrefs,saveHomePrefs,getHomeLevel,isExistingUser,shouldShowWelcome,HOME_LEVELS}from'./services/home-prefs.js';
import{recordAppOpen,shouldShowWelcomeBack,dismissWelcomeBack}from'./services/welcome-back.js';
import{onStorageError,onStorageRecovered,clearAllCaches,formatBytes}from'./services/storage.js';
import{recordBackupExport,snoozeBackupReminder}from'./services/backup-reminder.js';
import{collectHealthReport,formatHealthText}from'./services/health.js';import{getReminderSettings,saveReminderSettings,getPermissionState,clearInAppReminderState,dismissCatchUp,sendTestReminder,startReminderEngine,stopReminderEngine,checkRemindersNow,ensureTodayPrayerData}from'./services/reminders.js';import{exportPrayerIcs}from'./services/ics.js';import{getLocationPrefs}from'./services/location.js';
import{applyTheme}from'./services/theme.js';
import{apply,iso,PRAYERS}from'./services/tracker.js';
import{pwa,startPwa,install,update,setAutoUpdateEnabled,triggerUpdateCheck,hardRefreshApp}from'./services/pwa.js';
import{icon,mark}from'./modules/icons.js';
import{createRegistry}from'./core/registry.js';
import{modules}from'./modules/index.js';
import{tasbihLoad}from'./modules/tasbih.js';
import{setTasbihSnapshot}from'./services/activity.js';
import{knowledgeLoad}from'./services/knowledge.js';
import{enter as motionEnter,stagger}from'./services/motion.js';import{syncNavLens,syncSegmentedLenses,initLensListeners}from'./services/lens.js';
import en from'./i18n/en.js';import bn from'./i18n/bn.js';
let records=[],date=null,month=null,state={...DEFAULTS},previous=null,used='',timer,chain=Promise.resolve(),loaded=false,persisted=false,broken=false,health=null,lastSaveToastAt=0,catchUp=null,reminderBanner=null,remStatus='',icsStatus='',icsRangeDays=7,welcomeOpen=false,welcomeBackState=null,welcomePrevFocus=null;
const channel=self.BroadcastChannel?new BroadcastChannel('muwazib'):null;
/* Database work is queued, so a quick second tap waits instead of being dropped. */
const serial=f=>chain=chain.then(f,f);
async function load(){const d=await readAll();state={...DEFAULTS,...d.settings};previous=d.previous;records=d.records;const td=await tasbihLoad().catch(e=>{console.warn(e);return null});if(td)setTasbihSnapshot(td);await knowledgeLoad().catch(e=>console.warn(e))}
const registry=createRegistry(modules,STORE_NAMES);
const $=s=>document.querySelector(s);
const t=k=>({en,bn})[state.language][k]??en[k]??k;
const toastText=msg=>{clearTimeout(timer);$('#toast').textContent=msg;timer=setTimeout(()=>$('#toast').textContent='',4500)};
const toast=k=>toastText(t(k));
/* A1: Use userSaveFailed (not Quran audio's storageFull) and throttle to once per 10 seconds. */
onStorageError(()=>{const now=Date.now();if(now-lastSaveToastAt>=10000){lastSaveToastAt=now;toast('userSaveFailed')}if(shown==='settings')render()});
onStorageRecovered(()=>{if(shown==='settings')render()});
async function refreshHealth(){try{health=await collectHealthReport({pwa});if(shown==='settings')render()}catch{}}
/* Only the first hash segment picks the screen. Anything after it (for example #knowledge/hadith/hdt-4560) belongs to that screen. */
const route=()=>location.hash.slice(1).split('/')[0]||'home';
/* 0.14.0: Video Tutorial was merged into Activities. Old links and bookmarks land on Activities. */
const LEGACY={tutorials:'activities'};
const fixLegacy=()=>{const b=route();if(LEGACY[b])history.replaceState(history.state,'',`#${LEGACY[b]}`)};
fixLegacy();
/* Areas that handle their own moves between pages (Knowledge, Activities). The shell does not repaint for those. */
const SELF=['knowledge','activities'];
let shown=null;
const nonHomeUserKeys=()=>Object.entries(USER_DATA_KEYS).filter(([k])=>k!=='home').map(([,v])=>v);
function syncWelcomeBack(){
  const today=iso(new Date());
  if(!welcomeBackState||welcomeBackState.state?.lastOpenOn!==today){
    welcomeBackState=recordAppOpen(today);
  }
}
function isWelcomeBackActive(){
  return shouldShowWelcomeBack(welcomeBackState,iso(new Date()));
}
function closeWelcomeDialog(chosenLevel=null){
  const cur=loadHomePrefs();
  if(chosenLevel&&HOME_LEVELS.includes(chosenLevel)){
    saveHomePrefs({v:1,level:chosenLevel,onboarded:true});
  }else if(cur){
    saveHomePrefs({v:1,level:cur.level,onboarded:true});
  }else{
    saveHomePrefs({v:1,level:'steady',onboarded:true});
  }
  welcomeOpen=false;
  const restoreId=welcomePrevFocus;
  welcomePrevFocus=null;
  render();
  if(restoreId&&document.getElementById(restoreId))document.getElementById(restoreId).focus({preventScroll:true});
  else $('#main')?.focus({preventScroll:true});
}
function welcomeDialogMarkup(){
  if(!welcomeOpen)return '';
  const options=HOME_LEVELS.map(lv=>`<button type="button" class="welcome-option" data-welcome-level="${lv}"><strong>${t('hl_level_'+lv)}</strong><span class="muted">${t('hl_levelDesc_'+lv)}</span></button>`).join('');
  return `<div class="welcome-backdrop" id="welcome-dialog" role="dialog" aria-modal="true" aria-labelledby="welcome-dialog-title">
    <div class="welcome-sheet">
      <h2 id="welcome-dialog-title">${t('w_title')}</h2>
      <p class="muted">${t('w_intro')}</p>
      <div class="welcome-options">${options}</div>
      <div class="welcome-foot">
        <button type="button" class="rd-btn rd-btn-ghost" id="welcome-skip-btn">${t('w_skip')}</button>
      </div>
    </div>
  </div>`;
}
function mountWelcomeDialog(){
  const existing=document.getElementById('welcome-dialog');
  if(!welcomeOpen){if(existing)existing.remove();return;}
  if(existing)return;
  document.body.insertAdjacentHTML('beforeend',welcomeDialogMarkup());
  const first=document.querySelector('#welcome-dialog button');
  if(first)first.focus({preventScroll:true});
}
const link=(id,p,extra='')=>`<a class="${extra}" href="#${id}"${id===p?' aria-current="page"':''}>${icon(id)}<span>${t(id)}</span></a>`;
function render(){const p=route(),focus=document.activeElement?.id,root=document.documentElement;
 applyTheme(state.theme,loaded,state.style,state.calm);root.lang=state.language;

 $('.skip').textContent=t('skip');$('#nav').setAttribute('aria-label',t('nav'));
 $('#nav').innerHTML=`<a class="brand" href="#home">${mark}MUWAZIB</a>${link('home',p)}${registry.areas().includes('salah')?link('salah',p):''}${registry.areas().includes('quran')?link('quran',p):''}${link('explore',p,'mobile')}${link('settings',p)}<p class="group">${t('areas')}</p>${registry.areas().filter(i=>i!=='salah'&&i!=='quran').map(i=>link(i,p,'desk')).join('')}`;
 const ctx={t,state,previous,used,pwa,persisted,records,date,month,lang:state.language,health,catchUp,reminderBanner,remStatus,icsStatus,icsRangeDays,homeLevel:getHomeLevel(),welcomeBackActive:isWelcomeBackActive()},back=`<p><a class="back" href="#home">${t('back')}</a></p>`;
 const view=registry.view(p),opened=[...document.querySelectorAll('details')].map(x=>[x.id,x.open]);
 try{$('#main').innerHTML=view?view(ctx):`<h1>${t('missing')}</h1>${back}`}catch(e){console.warn(e);$('#main').innerHTML=`<h1>${t('fail')}</h1>${back}`}
 document.title=`${t(view?p:'missing')} | MUWAZIB`;
 if(pwa.waiting)$('#main').insertAdjacentHTML('afterbegin',`<p class="warn">${t('newVersion')} <button id="update">${t('update')}</button></p>`);
 if(broken)$('#main').insertAdjacentHTML('afterbegin',`<p class="warn" role="alert">${t('noStore')}</p>`);
 for(const[id,o]of opened){const x=document.getElementById(id);if(x)x.open=o}
 shown=p;
 if(p==='settings'&&!health)refreshHealth();
 if(focus&&!welcomeOpen)document.getElementById(focus)?.focus();mountWelcomeDialog();requestAnimationFrame(()=>{syncNavLens($('#nav'),loaded);syncSegmentedLenses($('#main'),loaded);document.querySelectorAll('.areas,.wr-grid,#kn .kn-cards,.lp-cards').forEach(el=>stagger(el,':scope > *',10))})}
/* One write at a time; the screen changes only after the write commits. */
const commit=(values,message)=>serial(async()=>{
 try{await writeSettings(values);const{previous:p,...s}=values;Object.assign(state,s);if(p!==undefined)previous=p;broken=false;channel?.postMessage('changed');render();toast(message)}catch{toast('fail')}})
const current=()=>({theme:state.theme,style:state.style,language:state.language,palette:state.palette,calm:state.calm});
const save=(work,message)=>serial(async()=>{try{await work();await load();broken=false;channel?.postMessage('changed');render();checkRemindersNow();toast(message)}catch{toast('fail')}});
function mark_(b){const{prayer,act,date:day=date??iso(new Date())}=b.dataset,id=`${day}:${prayer}`,old=records.find(r=>r.id===id);
 const same=old&&(old.fulfillmentType===act||(act==='missed'&&old.status==='missed'));
 if(old?.status==='fulfilled'&&!confirm(t('confirmChange')))return;
 save(()=>writePrayer(id,r=>apply(r,day,prayer,same?'pending':act)),'saved')}
function handleRemBanner(item){reminderBanner=item;if(shown==='home')render();else toastText(`${item.title}: ${item.body}`)}function handleCatchUp(cu){const prevKey=catchUp?.key||null;const nextKey=cu?.key||null;catchUp=cu;if(prevKey!==nextKey&&shown==='home')render()}const reminderOpts=()=>({getLang:()=>state.language,getRecords:()=>records,onBanner:handleRemBanner,onCatchUp:handleCatchUp});const actions={
 async export(){try{const tasbih=await tasbihLoad(),knowledge=await knowledgeLoad(),userData=collectUserData();const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(createBackup(state,records,tasbih,knowledge,userData),null,2)],{type:'application/json'}));a.download=`muwazib-backup-${new Date().toISOString().slice(0,10)}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);recordBackupExport();render();toast('exported')}catch{toast('exportFail')}},
 'br-dismiss-btn':()=>{snoozeBackupReminder();render()},'wb-dismiss-btn':()=>{const today=iso(new Date());const next=dismissWelcomeBack(today);welcomeBackState={prevLastOpenOn:today,state:next,isFirstOpen:false};render()},'show-welcome-btn':(b)=>{welcomePrevFocus=b?.id||'show-welcome-btn';welcomeOpen=true;document.getElementById('welcome-dialog')?.remove();render()},'welcome-skip-btn':()=>{closeWelcomeDialog(null)},'rem-enable-btn':async(b)=>{b.disabled=true;try{let perm=getPermissionState();if(perm==='default'&&typeof Notification!=='undefined'&&typeof Notification.requestPermission==='function'){try{perm=await Notification.requestPermission()}catch{perm=getPermissionState()}}saveReminderSettings({enabled:true});startReminderEngine(reminderOpts());remStatus=perm==='granted'?t('rem_enabledMsg'):t('rem_enabledBannerOnly');refreshHealth();render();toastText(remStatus);}finally{b.disabled=false}},'rem-load-btn':async(b)=>{b.disabled=true;remStatus=t('rem_loadingNow');render();try{const res=await ensureTodayPrayerData({force:true});remStatus=res.ok?t('rem_loadedNow'):t('rem_loadFailed');toastText(remStatus)}catch{remStatus=t('rem_loadFailed');toast('rem_loadFailed')}finally{b.disabled=false;render()}},'rem-disable-btn':()=>{saveReminderSettings({enabled:false});stopReminderEngine();clearInAppReminderState();catchUp=null;reminderBanner=null;remStatus=t('rem_disabledMsg');refreshHealth();render();toast('rem_disabledMsg');},'rem-test-btn':async(b)=>{b.disabled=true;try{const res=await sendTestReminder(state.language);if(res.via==='system'){remStatus=t('rem_testSystem');refreshHealth();}else{reminderBanner=res.item;remStatus=t('rem_testBanner');}render();toastText(remStatus);}finally{b.disabled=false}},'rem-banner-dismiss':()=>{reminderBanner=null;render()},'cu-dismiss-btn':(b)=>{const k=b.dataset.cuKey;if(k)dismissCatchUp(k);catchUp=null;render()},'ics-export-btn':async(b)=>{b.disabled=true;icsStatus=t('ics_exporting');render();try{const rs=getReminderSettings();const loc=getLocationPrefs();const res=await exportPrayerIcs({rangeDays:icsRangeDays,loc,lang:state.language,leadMinutes:rs.leadMinutes,prayers:rs.prayers});if(res.ok){let msg=t('ics_ok').replace('{count}',String(res.count)).replace('{start}',res.startDate).replace('{end}',res.endDate).replace('{file}',res.filename);if(res.skippedDays>0)msg+=' '+t('ics_skipped').replace('{skipped}',String(res.skippedDays));icsStatus=msg;toastText(msg);}else if(res.error==='no_timezone_data'){icsStatus=t('ics_noTz');toast('ics_noTz');}else if(res.error==='no_data'){icsStatus=t('ics_noData');toast('ics_noData');}else{icsStatus=t('ics_fail');toast('ics_fail');}}catch{icsStatus=t('ics_fail');toast('ics_fail');}finally{b.disabled=false;render();}},
 'health-refresh-btn':()=>refreshHealth(),
 'health-copy-btn':async()=>{try{const rep=health||await collectHealthReport({pwa});health=rep;const text=formatHealthText(rep);if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(text);toast('hl_copied')}else{throw new Error('no-clipboard')}}catch{toast('hl_copyFail')}},
 async persist(){persisted=await navigator.storage?.persist?.()??false;render();if(!persisted)toast('refused')},
 defaults(){commit({theme:DEFAULTS.theme,style:DEFAULTS.style,palette:DEFAULTS.palette,calm:DEFAULTS.calm},'saved')},
 rest(){const day=date??iso(new Date());if(!confirm(t('confirmRest')))return;
  save(async()=>{for(const p of PRAYERS){const id=`${day}:${p}`,old=records.find(r=>r.id===id);if(!old||old.status==='pending')await writePrayer(id,r=>apply(r,day,p,'missed'))}},'saved')},
 pick(){$('#import').click()},
 undo(){if(!previous?.theme)return;const{records:r,userData:u,userDataAbsent:ua,...s}=previous;save(async()=>{await restore(s,r,null);let failed=false;if(u){const res=restoreUserData(u);if(!res.ok)failed=true}if(Array.isArray(ua)&&ua.length){const rr=removeUserDataKeys(ua);if(rr.failed.length)failed=true}if(u?.reminders?.enabled&&getPermissionState()!=='granted'){saveReminderSettings({enabled:false});stopReminderEngine();clearInAppReminderState();catchUp=null;reminderBanner=null}else if(getReminderSettings().enabled){startReminderEngine(reminderOpts())}else{stopReminderEngine()}if(failed)toast('backupUserDataFail')},'restored')},
 async install(){try{toast(await install()==='accepted'?'installed':'dismissed')}catch{toast('installFail')}render()},
 update(b){b.disabled=true;update(()=>{b.disabled=false;toast('updateFail')})},
 'clear-cache-btn':()=>{const res=clearAllCaches();render();toastText(res.removed>0?`${t('cacheCleared')} (${formatBytes(res.freedBytes)})`:t('cacheClearNone'));if(getReminderSettings().enabled&&(typeof navigator==='undefined'||navigator.onLine!==false)){ensureTodayPrayerData().then(()=>render())}},
 'repair-cache-btn':async(b)=>{if(navigator.onLine===false){toast('repairCacheOffline');return}if(!confirm(t('repairCacheConfirm')))return;b.disabled=true;const res=await hardRefreshApp();if(!res?.ok){b.disabled=false;toast(res?.reason==='offline'?'repairCacheOffline':'fail')}},
 'check-update-btn':async(b)=>{const s=$('#upd-status');if(navigator.onLine===false){if(s)s.textContent=t('offlineCannotCheck');toast('offlineCannotCheck');return}b.disabled=true;if(s)s.textContent=t('checkingUpdate');try{const res=await triggerUpdateCheck();if(res.status==='offline'){if(s)s.textContent=t('offlineCannotCheck');toast('offlineCannotCheck')}else if(res.status==='update-found'){if(s)s.textContent=t('updateFound');update(()=>{b.disabled=false;toast('updateFail')});return}else if(res.status==='up-to-date'||res.status==='no-reg'){if(s)s.textContent=t('upToDate')}else{if(s)s.textContent=t('updateCheckFailed')}}catch{if(s)s.textContent=t('updateCheckFailed')}finally{b.disabled=false}}
};
document.addEventListener('keydown',e=>{if(!welcomeOpen)return;const dlg=document.getElementById('welcome-dialog');if(!dlg)return;if(e.key==='Escape'){e.preventDefault();closeWelcomeDialog(null);return;}if(e.key==='Tab'){const items=[...dlg.querySelectorAll('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])')].filter(el=>!el.disabled);if(!items.length)return;const first=items[0],last=items[items.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}});
document.addEventListener('click',e=>{if(e.target.closest('.skip')){e.preventDefault();$('#main').focus();return}
 const b=e.target.closest('button');if(!b)return;const{theme,style,language,palette,day,month:mo,act,welcomeLevel,homeLevel}=b.dataset;
 if(welcomeLevel){closeWelcomeDialog(welcomeLevel);return}
 if(homeLevel&&HOME_LEVELS.includes(homeLevel)){saveHomePrefs({v:1,level:homeLevel,onboarded:true});render();toast('saved');return}
 if(act){mark_(b);return}if(day){date=day;month=null;if(location.hash!=='#salah')location.hash='salah';else render();return}
 if(mo){month=mo;render();return}if(palette){commit({palette},'saved');return}if(style){commit({style},'saved');return}
 if(theme)commit({theme},'saved');else if(language)commit({language},'saved');else actions[b.id]?.(b)});
document.addEventListener('change',async e=>{const input=e.target;if(input.dataset.remPrayer){const p=input.dataset.remPrayer;saveReminderSettings({prayers:{[p]:!!input.checked}});checkRemindersNow();toast('saved');return}if(input.id==='rem-lead-select'){saveReminderSettings({leadMinutes:Number(input.value)});checkRemindersNow();toast('saved');return}if(input.id==='rem-sunrise-toggle'){saveReminderSettings({sunriseReminder:!!input.checked});checkRemindersNow();toast('saved');return}if(input.id==='rem-daily-toggle'){saveReminderSettings({dailyReminder:{enabled:!!input.checked}});checkRemindersNow();toast('saved');return}if(input.id==='rem-daily-time'){if(input.value){saveReminderSettings({dailyReminder:{time:input.value}});checkRemindersNow();toast('saved')}return}if(input.id==='ics-range-select'){icsRangeDays=Number(input.value)||7;return}if(input.id==='auto-update-toggle'){setAutoUpdateEnabled(!!input.checked);toast('saved');return}if(input.id==='calm-orb'){commit({calm:!!input.checked},'saved');return}if(input.id==='pick-day'){if(input.value&&input.value<=iso(new Date())){date=input.value;month=null;render()}return}if(input.id!=='import')return;const f=input.files[0];input.value='';if(!f)return;
 try{if(f.size>2e7)throw new Error('badData');const b=parseBackup(await f.text());if(confirm(t('confirm'))){const prevUserData=b.userData!==undefined?collectUserData():undefined;const userDataAbsent=b.userData!==undefined?findAbsentUserDataKeys(b.userData):undefined;let userDataFailed=false;await save(async()=>{await restore({style:DEFAULTS.style,calm:DEFAULTS.calm,...b.settings,...(b.tasbih?{tasbih:b.tasbih}:{}),...(b.knowledge?{knowledge:b.knowledge}:{})},b.records,{...current(),records:b.records?records:null,...(b.tasbih?{tasbih:await tasbihLoad()}:{}),...(b.knowledge?{knowledge:await knowledgeLoad()}:{}),...(prevUserData!==undefined?{userData:prevUserData}:{}),...(userDataAbsent?.length?{userDataAbsent}:{})});if(b.userData!==undefined){const ur=restoreUserData(b.userData);if(!ur.ok)userDataFailed=true;if(b.userData.reminders&&b.userData.reminders.enabled&&getPermissionState()!=='granted'){saveReminderSettings({enabled:false});stopReminderEngine();clearInAppReminderState();catchUp=null;reminderBanner=null;toast('rem_restoreDisabled')}else if(getReminderSettings().enabled){startReminderEngine(reminderOpts())}else{stopReminderEngine()}}if(!b.userData?.home&&loadHomePrefs()===null){saveHomePrefs({v:1,level:'steady',onboarded:true})}welcomeOpen=false;document.getElementById('welcome-dialog')?.remove()},userDataFailed?'backupUserDataFail':'restored')}}
 catch(x){toast(en[x.message]?x.message:'fail')}});
/* Screen changes use the shared motion system (services/motion.js): forward moves up into place, going back moves down into place.
   Reduced-motion is handled inside motion.js. */
let direction='forward';
if(self.navigation?.addEventListener)navigation.addEventListener('navigate',e=>{direction=e.navigationType==='traverse'?'back':'forward'});
/* Moves inside Knowledge and Activities are handled by those screens, so only a change of section repaints everything. */
addEventListener('hashchange',()=>{fixLegacy();if(SELF.includes(route())&&shown===route()){requestAnimationFrame(()=>syncSegmentedLenses($('#main'),true));return;}if(route()!=='salah'){date=null;month=null}render();scrollTo(0,0);$('#main').focus({preventScroll:true});motionEnter($('#main'),direction);direction='forward'});initLensListeners();
try{await serial(load);loaded=true;syncWelcomeBack();const nhk=nonHomeUserKeys();if(shouldShowWelcome({records,userKeys:nhk})){welcomeOpen=true;}else if(loadHomePrefs()===null&&isExistingUser({records,userKeys:nhk})){saveHomePrefs({v:1,level:'steady',onboarded:true});}render();startReminderEngine(reminderOpts())}catch{broken=true;render()}
channel?.addEventListener('message',()=>serial(load).then(render).catch(()=>toast('fail')));
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!document.querySelector('iframe')){syncWelcomeBack();render()}});
startPwa(render);
await registry.start();render();
navigator.storage?.persisted?.().then(v=>{persisted=v;render()});
navigator.serviceWorker?.ready.then(()=>{pwa.ready=true;render()});
navigator.storage?.estimate?.().then(e=>{used=Math.ceil(e.usage/1024)+' KB';render()}).catch(()=>{});
