import{palettes}from'./salah.js';
import{THEMES,STYLES,LANGS,VERSION,FEEDBACK_URL}from'../config.js';
import{isAutoUpdateEnabled}from'../services/pwa.js';
import{getStorageStats,formatBytes,hasCriticalSaveError}from'../services/storage.js';
import{FARD_PRAYERS,VALID_LEADS,getReminderSettings,getPermissionState,isIosDevice,isStandaloneMode,hasCachedPrayerData,getLastDeliveredAt}from'../services/reminders.js';
import{getLocationPrefs}from'../services/location.js';
import{localIso}from'../services/tracker.js';

export const SETTINGS_GROUPS_SESSION_KEY='muwazib-settings-groups-v1';
const DEFAULT_OPEN=Object.freeze({
  'set-grp-look':true,
  'set-grp-reminders':false,
  'set-grp-updates':true,
  'set-grp-data':false,
  'set-grp-health':false,
  'set-grp-about':false,
});

const esc=s=>String(s??'').replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);

export function readSettingsGroupState(){
  try{
    const raw=typeof sessionStorage!=='undefined'?sessionStorage.getItem(SETTINGS_GROUPS_SESSION_KEY):null;
    if(!raw)return{...DEFAULT_OPEN};
    const parsed=JSON.parse(raw);
    if(!parsed||typeof parsed!=='object')return{...DEFAULT_OPEN};
    const out={...DEFAULT_OPEN};
    for(const k of Object.keys(DEFAULT_OPEN)){
      if(typeof parsed[k]==='boolean')out[k]=parsed[k];
    }
    return out;
  }catch{
    return{...DEFAULT_OPEN};
  }
}

export function saveSettingsGroupState(id,isOpen){
  if(!Object.prototype.hasOwnProperty.call(DEFAULT_OPEN,id))return;
  try{
    if(typeof sessionStorage==='undefined')return;
    const cur=readSettingsGroupState();
    cur[id]=!!isOpen;
    sessionStorage.setItem(SETTINGS_GROUPS_SESSION_KEY,JSON.stringify(cur));
  }catch{}
}

const collapsible=(id,title,body,isOpen)=>`<details class="set set-group" id="${esc(id)}"${isOpen?' open':''}><summary class="set-summary">${esc(title)}</summary><div class="set-body">${body}</div></details>`;

function healthBody(t,health){
  if(!health){
    return `<p class="muted">${esc(t('hl_desc'))}</p><div class="row"><button type="button" id="health-refresh-btn">${esc(t('hl_refresh'))}</button></div>`;
  }
  const errEntries=Object.entries(health.lastApiErrors||{});
  const errText=errEntries.length?errEntries.map(([svc,info])=>`${svc}: ${info.code}`).join(' · '):t('hl_none');
  const swLbl=t('hl_sw_'+health.swState);
  const intLbl=t('hl_int_'+health.integrityStatus);
  return `<p class="muted">${esc(t('hl_desc'))}</p>
    <dl class="hl-list">
      <div><dt>${esc(t('hl_version'))}</dt><dd>${esc(health.appVersion)}</dd></div>
      <div><dt>${esc(t('hl_sw'))}</dt><dd>${esc(swLbl)}</dd></div>
      <div><dt>${esc(t('hl_cache'))}</dt><dd>${esc(t(health.shellCachePresent?'hl_yes':'hl_no'))}</dd></div>
      <div><dt>${esc(t('hl_idb'))}</dt><dd>${esc(t(health.idbOk?'hl_ok':'hl_error'))}</dd></div>
      <div><dt>${esc(t('hl_lsUser'))}</dt><dd>${formatBytes(health.localStorageUserBytes)}</dd></div>
      <div><dt>${esc(t('hl_lsCache'))}</dt><dd>${formatBytes(health.localStorageCacheBytes)}</dd></div>
      <div><dt>${esc(t('hl_integrity'))}</dt><dd>${esc(intLbl)}</dd></div>
      <div><dt>${esc(t('hl_apiErrors'))}</dt><dd>${esc(errText)}</dd></div>
      <div><dt>${esc(t('hl_notifPerm'))}</dt><dd>${esc(t('rem_perm_'+(health.notificationPermission||'unsupported')))}</dd></div>
      <div><dt>${esc(t('hl_reminders'))}</dt><dd>${esc(t(health.remindersEnabled?'hl_remOn':'hl_remOff'))}</dd></div>
      <div><dt>${esc(t('hl_lastRem'))}</dt><dd>${esc(health.lastReminderDeliveredAt?new Date(health.lastReminderDeliveredAt).toLocaleString():t('rem_never'))}</dd></div>
    </dl>
    <div class="row">
      <button type="button" id="health-copy-btn">${esc(t('hl_copy'))}</button>
      <button type="button" id="health-refresh-btn">${esc(t('hl_refresh'))}</button>
    </div>`;
}

function remindersBody(ctx){
  const{t,lang,remStatus,icsStatus,icsRangeDays=7}=ctx;
  const rs=getReminderSettings();
  const perm=getPermissionState();
  const iosNeedsInstall=isIosDevice()&&!isStandaloneMode();
  const loc=getLocationPrefs();
  const todayIso=localIso(new Date());
  const hasTodayCache=hasCachedPrayerData(todayIso,loc);
  const lastDel=getLastDeliveredAt();
  const lastDelText=lastDel?new Date(lastDel).toLocaleString(lang==='bn'?'bn-BD':'en-GB'):t('rem_never');
  const permText=t('rem_perm_'+perm);
  const statusText=rs.enabled?t('rem_on'):t('rem_off');
  const prayerChecks=FARD_PRAYERS.map(p=>`<label class="rem-check"><input type="checkbox" data-rem-prayer="${p}"${rs.prayers[p]?' checked':''}><span>${esc(t('rem_'+p))}</span></label>`).join('');
  const leadOpts=VALID_LEADS.map(m=>`<option value="${m}"${rs.leadMinutes===m?' selected':''}>${esc(t('rem_lead_'+m))}</option>`).join('');
  const icsOpts=[7,14,30].map(d=>`<option value="${d}"${Number(icsRangeDays)===d?' selected':''}>${esc(t('ics_days_'+d))}</option>`).join('');
  return `<div class="rem-box">
    <p class="muted">${esc(t('rem_note'))}</p>
    <p class="muted rem-privacy">${esc(t('rem_privacyNote'))}</p>
    <dl class="hl-list">
      <div><dt>${esc(t('rem_statusLabel'))}</dt><dd id="rem-state-val">${esc(statusText)}</dd></div>
      <div><dt>${esc(t('rem_permLabel'))}</dt><dd id="rem-perm-val">${esc(permText)}</dd></div>
      <div><dt>${esc(t('rem_lastDelivered'))}</dt><dd>${esc(lastDelText)}</dd></div>
    </dl>
    ${iosNeedsInstall?`<p class="warn">${esc(t('rem_iosHint'))}</p>`:''}
    ${perm==='denied'?`<p class="warn">${esc(t('rem_deniedHelp'))}</p>`:''}
    ${perm==='unsupported'?`<p class="muted">${esc(t('rem_unsupportedHelp'))}</p>`:''}
    ${rs.enabled&&!hasTodayCache?`<p class="warn">${esc(t('rem_noCache'))} <button type="button" id="rem-load-btn">${esc(t('rem_loadNow'))}</button></p>`:!hasTodayCache?`<p class="warn">${esc(t('rem_noCache'))}</p>`:''}
    <div class="row">
      ${rs.enabled
        ?`<button type="button" id="rem-disable-btn">${esc(t('rem_disable'))}</button>`
        :`<button type="button" class="primary" id="rem-enable-btn">${esc(t('rem_enable'))}</button>`}
      <button type="button" id="rem-test-btn">${esc(t('rem_test'))}</button>
    </div>
    ${remStatus?`<p class="muted" id="rem-status" role="status">${esc(remStatus)}</p>`:`<p class="muted" id="rem-status" role="status"></p>`}
    <div class="rem-grid">
      <div>
        <p class="rem-sublabel">${esc(t('rem_prayersLabel'))}</p>
        <div class="rem-prayers">${prayerChecks}</div>
      </div>
      <label class="rem-field" for="rem-lead-select">
        <span>${esc(t('rem_leadLabel'))}</span>
        <select id="rem-lead-select">${leadOpts}</select>
      </label>
    </div>
    <div class="rem-toggles">
      <label class="clay-switch-row" for="rem-sunrise-toggle">
        <span><b>${esc(t('rem_sunrise'))}</b><small class="muted">${esc(t('rem_sunriseHelp'))}</small></span>
        <input id="rem-sunrise-toggle" class="clay-switch" type="checkbox"${rs.sunriseReminder?' checked':''}>
      </label>
      <label class="clay-switch-row" for="rem-daily-toggle">
        <span><b>${esc(t('rem_daily'))}</b></span>
        <input id="rem-daily-toggle" class="clay-switch" type="checkbox"${rs.dailyReminder?.enabled?' checked':''}>
      </label>
      <label class="rem-field" for="rem-daily-time">
        <span>${esc(t('rem_dailyTime'))}</span>
        <input id="rem-daily-time" type="time" value="${esc(rs.dailyReminder?.time||'20:00')}">
      </label>
    </div>
  </div>
  <div class="ics-box">
    <h3>${esc(t('ics_title'))}</h3>
    <p class="muted">${esc(t('ics_desc'))}</p>
    <div class="row ics-row">
      <label class="rem-field" for="ics-range-select">
        <span>${esc(t('ics_rangeLabel'))}</span>
        <select id="ics-range-select">${icsOpts}</select>
      </label>
      <button type="button" id="ics-export-btn">${esc(t('ics_export'))}</button>
    </div>
    ${icsStatus?`<p class="muted" id="ics-status" role="status">${esc(icsStatus)}</p>`:`<p class="muted" id="ics-status" role="status"></p>`}
    <p class="muted ics-note">${esc(t('ics_reexportNote'))}</p>
  </div>`;
}

export function isSafeFeedbackUrl(url){return typeof url==='string'&&/^https:\/\/[^\s]+$/i.test(url.trim());}

function installHelpMarkup(t){
  return `<div class="install-help" id="install-help">
    <h3>${esc(t('install_title'))}</h3>
    <div class="install-grid">
      <div class="install-card">
        <strong>${esc(t('install_androidTitle'))}</strong>
        <ol>
          <li>${esc(t('install_android1'))}</li>
          <li>${esc(t('install_android2'))}</li>
          <li>${esc(t('install_android3'))}</li>
        </ol>
      </div>
      <div class="install-card">
        <strong>${esc(t('install_iosTitle'))}</strong>
        <ol>
          <li>${esc(t('install_ios1'))}</li>
          <li>${esc(t('install_ios2'))}</li>
          <li>${esc(t('install_ios3'))}</li>
        </ol>
      </div>
    </div>
  </div>`;
}

function feedbackLinkMarkup(t,url=FEEDBACK_URL){
  if(!isSafeFeedbackUrl(url))return '';
  const clean=url.trim();
  return `<p class="settings-feedback-row"><a class="rd-btn rd-btn-sm rd-btn-ghost" id="settings-feedback-link" href="${esc(clean)}" target="_blank" rel="noopener noreferrer">${esc(t('feedback_link'))}</a></p>`;
}

export const settings=ctx=>{
  const{t,state,previous,used,pwa,persisted,health}=ctx;
  const autoUpd=isAutoUpdateEnabled();
  const online=typeof navigator==='undefined'||navigator.onLine!==false;
  const ls=getStorageStats();
  const saveErr=hasCriticalSaveError();
  const open=readSettingsGroupState();

  const jumpRow=`<div class="set-jump" role="group" aria-label="${esc(t('set_jumpLabel'))}">
    <button type="button" class="set-jump-btn" data-set-jump="set-grp-look">${esc(t('set_jumpLook'))}</button>
    <button type="button" class="set-jump-btn" data-set-jump="set-grp-reminders">${esc(t('set_jumpReminders'))}</button>
    <button type="button" class="set-jump-btn" data-set-jump="set-grp-updates">${esc(t('set_jumpUpdates'))}</button>
    <button type="button" class="set-jump-btn" data-set-jump="set-grp-data">${esc(t('set_jumpData'))}</button>
    <button type="button" class="set-jump-btn" data-set-jump="set-grp-about">${esc(t('set_jumpAbout'))}</button>
  </div>`;

  const lookContent=`<div class="swatches">${THEMES.map(v=>`<button id="theme-${v}" data-theme="${v}" aria-pressed="${state.theme===v}"><i data-theme="${v}" aria-hidden="true"><u></u><s></s></i>${t(v)}</button>`).join('')}</div>
    <div data-heat="${state.palette}">${palettes(ctx)}</div>
    <div class="clay-style-row">
      <p class="muted" id="style-label">${t('visualStyle')}</p>
      <div class="row segmented" role="group" aria-labelledby="style-label">${STYLES.map(v=>`<button id="style-${v}" data-style="${v}" aria-pressed="${(state.style||'glass')===v}">${t('style_'+v)}</button>`).join('')}</div>
      <p class="muted style-note">${t('styleNote')}</p>
    </div>
    <p><button id="defaults">${t('defaults')}</button></p>
    <div class="set-lang-row">
      <p class="muted" id="lang-label">${t('language')}</p>
      <div class="row segmented" role="group" aria-labelledby="lang-label">${LANGS.map(v=>`<button id="lang-${v}" data-language="${v}" lang="${v}" aria-pressed="${state.language===v}">${v==='en'?'English':'বাংলা'}</button>`).join('')}</div>
    </div>`;

  const updatesContent=`<p class="set-version"><b>MUWAZIB ${VERSION}</b> · ${t(pwa.ready?'ready':'notReady')}</p>
    ${pwa.installed?`<p class="muted">${t('installed')}</p>`:pwa.installEvent?`<p><button id="install" class="primary">${t('install')}</button></p>`:installHelpMarkup(t)}
    <div class="upd-box">
      <label class="clay-switch-row" for="auto-update-toggle">
        <span><b>${t('autoCheckUpdate')}</b><small class="muted">${t('autoCheckUpdateHelp')}</small></span>
        <input id="auto-update-toggle" class="clay-switch" type="checkbox"${autoUpd?' checked':''}>
      </label>
      <div class="row">
        <button type="button" id="check-update-btn">${t('checkUpdateNow')}</button>
        ${online?`<button type="button" id="repair-cache-btn">${t('repairCache')}</button>`:''}
      </div>
      <p class="muted" id="upd-status" role="status"></p>
    </div>`;

  const dataContent=`${saveErr?`<p class="warn" role="alert">${esc(t('userSaveFailed'))}</p>`:''}<p>${t('local')}</p><p class="muted">${t('used')}: ${used||t('unknown')}<br>${t('userDataSize')}: ${formatBytes(ls.userBytes)}<br>${t('cacheDataSize')}: ${formatBytes(ls.cacheBytes)}<br>${t(persisted?'kept':'notKept')}</p>
    <div class="row">${persisted?'':`<button id="persist">${t('askKeep')}</button>`}<button id="export">${t('export')}</button><button id="pick">${t('import')}</button><input id="import" type="file" accept=".json,application/json" hidden>${previous?.theme?`<button id="undo">${t('undo')}</button>`:''}<button type="button" id="clear-cache-btn">${t('clearCache')}</button></div>`;

  const aboutContent=`<p><b>MUWAZIB</b>. ${t('support')}</p>
    <p>MUWAZIB ${VERSION}. ${t('privacy')}</p>
    ${feedbackLinkMarkup(t)}`;

  return `<h1>${t('settings')}</h1>`
    +jumpRow
    +collapsible('set-grp-look',t('set_grpLook'),lookContent,open['set-grp-look'])
    +collapsible('set-grp-reminders',t('rem_title'),remindersBody(ctx),open['set-grp-reminders'])
    +collapsible('set-grp-updates',t('set_grpUpdates'),updatesContent,open['set-grp-updates'])
    +collapsible('set-grp-data',t('data'),dataContent,open['set-grp-data'])
    +collapsible('set-grp-health',t('hl_title'),healthBody(t,health),open['set-grp-health'])
    +collapsible('set-grp-about',t('set_grpAbout'),aboutContent,open['set-grp-about']);
};
