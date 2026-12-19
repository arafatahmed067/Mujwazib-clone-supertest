import{palettes}from'./salah.js';
import{THEMES,STYLES,LANGS,VERSION}from'../config.js';
import{isAutoUpdateEnabled}from'../services/pwa.js';
const group=(t,title,body)=>`<section class="set"><h2>${t(title)}</h2><div>${body}</div></section>`;
export const settings=ctx=>{
  const{t,state,previous,used,pwa,persisted,lang}=ctx;
  const isBn=lang==='bn';
  const autoUpd=isAutoUpdateEnabled();
  return`<h1>${t('settings')}</h1>`
    +group(t,'theme',`<div class="swatches">${THEMES.map(v=>`<button id="theme-${v}" data-theme="${v}" aria-pressed="${state.theme===v}"><i data-theme="${v}" aria-hidden="true"><u></u><s></s></i>${t(v)}</button>`).join('')}</div>
      <div data-heat="${state.palette}">${palettes(ctx)}</div>
      <div class="clay-style-row">
        <p class="muted" id="style-label">${t('visualStyle')}</p>
        <div class="row segmented" role="group" aria-labelledby="style-label">${STYLES.map(v=>`<button id="style-${v}" data-style="${v}" aria-pressed="${(state.style||'glass')===v}">${t('style_'+v)}</button>`).join('')}</div>
        <p class="muted style-note">${t('styleNote')}</p>
      </div>
      <p><button id="defaults">${t('defaults')}</button></p>`)
    +group(t,'language',`<div class="row segmented">${LANGS.map(v=>`<button id="lang-${v}" data-language="${v}" lang="${v}" aria-pressed="${state.language===v}">${v==='en'?'English':'বাংলা'}</button>`).join('')}</div>`)
    +group(t,'data',`<p>${t('local')}</p><p class="muted">${t('used')}: ${used||t('unknown')}<br>${t(persisted?'kept':'notKept')}</p>
      <div class="row">${persisted?'':`<button id="persist">${t('askKeep')}</button>`}<button id="export">${t('export')}</button><button id="pick">${t('import')}</button><input id="import" type="file" accept=".json,application/json" hidden>${previous?.theme?`<button id="undo">${t('undo')}</button>`:''}</div>`)
    +group(t,'about',`<p><b>MUWAZIB</b>. ${t('support')}</p>
      <p>${t(pwa.ready?'ready':'notReady')}</p>
      <p>MUWAZIB ${VERSION}. ${t('privacy')}</p>
      <div class="upd-box">
        <label class="clay-switch-row" for="auto-update-toggle">
          <span><b>${t('autoCheckUpdate')}</b><small class="muted">${t('autoCheckUpdateHelp')}</small></span>
          <input id="auto-update-toggle" class="clay-switch" type="checkbox"${autoUpd?' checked':''}>
        </label>
        <div class="row">
          <button type="button" id="check-update-btn">${t('checkUpdateNow')}</button>
        </div>
        <p class="muted" id="upd-status" role="status"></p>
      </div>
      ${pwa.installed?`<p class="muted">${t('installed')}</p>`:pwa.installEvent?`<button id="install">${t('install')}</button>`:`<p class="muted">${t('noInstall')}</p>`}`);
};