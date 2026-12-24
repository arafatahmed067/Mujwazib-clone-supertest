import{THEMES,STYLES}from'../config.js';
/* The one place that applies colour theme and visual style. IndexedDB is the source of truth; localStorage mirrors let theme-boot.js paint before the database opens. */
export function ensureClaySheet(active){const id='clay-css';let link=document.getElementById(id);if(active){if(!link){link=document.createElement('link');link.id=id;link.rel='stylesheet';link.href='css/clay.css';document.head.appendChild(link)}link.disabled=false}else if(link){link.disabled=true}}
export function applyStyle(style,remember,calm){const root=document.documentElement,s=STYLES.includes(style)?style:STYLES[0];
 if(s==='clay'){root.dataset.style='clay';ensureClaySheet(true)}else{delete root.dataset.style;ensureClaySheet(false)}
 if(calm!==undefined){if(calm)root.dataset.calm='on';else delete root.dataset.calm}
 if(remember)try{localStorage.setItem('muwazib-style',s);if(calm!==undefined)localStorage.setItem('muwazib-calm',calm?'1':'0')}catch{}}
export function applyTheme(theme,remember,style,calm){const root=document.documentElement;root.dataset.theme=THEMES.includes(theme)?theme:THEMES[0];
 if(style!==undefined)applyStyle(style,remember,calm);
 const meta=document.querySelector('meta[name=theme-color]');if(meta)meta.content=getComputedStyle(root).getPropertyValue('--bg').trim();
 if(remember)try{localStorage.setItem('muwazib-theme',root.dataset.theme)}catch{}}

if(typeof document!=='undefined'&&document.addEventListener)document.addEventListener('visibilitychange',()=>{if(document.hidden)document.documentElement.dataset.page='hidden';else delete document.documentElement.dataset.page});
