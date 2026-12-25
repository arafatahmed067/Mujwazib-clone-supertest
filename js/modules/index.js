import{AREAS}from'../config.js';import{home,areaList}from'./home.js';import{settings}from'./settings.js';import{salah}from'./salah.js';import{initAfterSalah}from'./after-salah.js';import{quranView,quranInit,quranDispose}from'./quran.js';import{tasbihView,tasbihInit}from'./tasbih.js';import{learnView,learnInit}from'./learn.js';import{knowledgeView,knowledgeInit}from'./knowledge.js';
import{worshipView,worshipInit}from'./worship.js';import{ramadanView,ramadanInit}from'./ramadan.js';
import{akhirahView,akhirahInit}from'./akhirah.js';
import{icon}from'./icons.js';
const preview=id=>({t})=>`<div class="preview">${icon(id)}<h1>${t(id)}</h1><p class="tag">${t('planned')}</p><p>${t('d_'+id)}</p><p>${t('notYet')}</p><p><a class="back" href="#home">${t('back')}</a></p></div>`;
/* Order matters: list a dependency before the module that requires it. */
export const modules=[{id:'home',view:home},{id:'settings',stores:['settings'],view:settings},
 {id:'explore',view:({t})=>`<h1>${t('areas')}</h1>${areaList(t)}`},
 ...AREAS.map(a=>{if(a.id==='salah')return{id:a.id,enabled:a.enabled,area:true,stores:['prayers'],view:salah,init:initAfterSalah};
  if(a.id==='quran')return{id:a.id,enabled:a.enabled,area:true,stores:['quran','audio'],view:quranView,init:quranInit,dispose:quranDispose};
  if(a.id==='dhikr')return{id:a.id,enabled:a.enabled,area:true,stores:['settings'],view:tasbihView,init:tasbihInit};
  if(a.id==='knowledge')return{id:a.id,enabled:a.enabled,area:true,stores:['settings'],view:knowledgeView,init:knowledgeInit};
  if(a.id==='worship')return{id:a.id,enabled:a.enabled,area:true,stores:['prayers','settings'],view:worshipView,init:worshipInit};
  if(a.id==='activities')return{id:a.id,enabled:a.enabled,area:true,stores:[],view:learnView,init:learnInit}; if(a.id==='akhirah')return{id:a.id,enabled:a.enabled,area:true,stores:['settings'],view:akhirahView,init:akhirahInit};
  if(a.id==='ramadan')return{id:a.id,enabled:a.enabled,area:true,stores:[],view:ramadanView,init:ramadanInit};
  return{id:a.id,enabled:a.enabled,area:true,stores:[],view:preview(a.id)}})];
